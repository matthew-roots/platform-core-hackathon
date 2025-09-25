"""
Entity detection utilities for persistence interceptor.

This module provides utilities to detect entities in workflow/activity outputs
and prepare them for persistence with proper parent-child relationships.
"""

import logging
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple
from dataclasses import dataclass


@dataclass
class EntityContext:
    """Context information for entity persistence."""
    workflow_id: str
    run_id: str
    activity_id: Optional[str] = None
    activity_type: Optional[str] = None
    organization_id: Optional[str] = None
    flow_execution_id: Optional[str] = None
    timestamp: Optional[datetime] = None


@dataclass
class DetectedEntity:
    """Represents a detected entity with metadata for persistence."""
    entity_type: str  # 'items', 'documents', 'fields'
    entity_id: str
    data: Dict[str, Any]
    parent_id: Optional[str] = None
    parent_type: Optional[str] = None
    context: Optional[EntityContext] = None


class EntityDetector:
    """
    Detects entities in workflow/activity outputs for persistence.
    
    Looks for specific keys at the top level and nested levels:
    - 'items': Top-level only, can contain nested 'documents' and 'fields'
    - 'documents': Top-level or nested in 'items', can contain nested 'fields'
    - 'fields': Top-level, nested in 'items', or nested in 'documents'
    """
    
    ENTITY_KEYS: Set[str] = {'items', 'documents', 'fields'}
    
    def __init__(self, logger: Optional[logging.Logger] = None):
        self.logger = logger or logging.getLogger(__name__)
    
    def detect_entities(self, output: Any) -> List[DetectedEntity]:
        """
        Detect entities in the given output.
        
        Args:
            output: The output data to scan for entities
            
        Returns:
            List of detected entities with their relationships
        """
        if not isinstance(output, dict):
            return []
        
        entities: List[DetectedEntity] = []
        
        # Check for top-level entity keys
        for key in self.ENTITY_KEYS:
            if key in output:
                self.logger.debug(f"Found top-level entity key: {key}")
                entities.extend(self._extract_entities(key, output[key]))
        
        return entities
    
    def _extract_entities(
        self, 
        entity_type: str, 
        data: Any, 
        parent_id: Optional[str] = None,
        parent_type: Optional[str] = None
    ) -> List[DetectedEntity]:
        """
        Extract entities from data with proper parent-child relationships.
        
        Args:
            entity_type: Type of entity ('items', 'documents', 'fields')
            data: The entity data
            parent_id: ID of parent entity if this is nested
            parent_type: Type of parent entity if this is nested
            
        Returns:
            List of detected entities
        """
        entities: List[DetectedEntity] = []
        
        if not isinstance(data, (list, dict)):
            return entities
        
        # Handle list of entities
        if isinstance(data, list):
            for item in data:
                if isinstance(item, dict):
                    entity_id = self._generate_entity_id()
                    entity = DetectedEntity(
                        entity_type=entity_type,
                        entity_id=entity_id,
                        data=item,
                        parent_id=parent_id,
                        parent_type=parent_type
                    )
                    entities.append(entity)
                    
                    # Check for nested entities in this item
                    nested_entities = self._check_for_nested_entities(
                        item, entity_id, entity_type
                    )
                    entities.extend(nested_entities)
        
        # Handle single entity (dict)
        elif isinstance(data, dict):
            entity_id = self._generate_entity_id()
            entity = DetectedEntity(
                entity_type=entity_type,
                entity_id=entity_id,
                data=data,
                parent_id=parent_id,
                parent_type=parent_type
            )
            entities.append(entity)
            
            # Check for nested entities
            nested_entities = self._check_for_nested_entities(
                data, entity_id, entity_type
            )
            entities.extend(nested_entities)
        
        return entities
    
    def _check_for_nested_entities(
        self, 
        data: Dict[str, Any], 
        parent_id: str, 
        parent_type: str
    ) -> List[DetectedEntity]:
        """
        Check for nested entity keys within an entity.
        
        Args:
            data: The entity data to check
            parent_id: ID of the parent entity
            parent_type: Type of the parent entity
            
        Returns:
            List of nested entities found
        """
        entities: List[DetectedEntity] = []
        
        # Define what can be nested in what
        allowed_nested = {
            'items': {'documents', 'fields'},
            'documents': {'fields'},
            'fields': set()  # fields can't contain other entities
        }
        
        allowed_keys = allowed_nested.get(parent_type, set())
        
        for key in allowed_keys:
            if key in data:
                self.logger.debug(
                    f"Found nested {key} in {parent_type} entity {parent_id}"
                )
                nested_entities = self._extract_entities(
                    key, data[key], parent_id, parent_type
                )
                entities.extend(nested_entities)
        
        return entities
    
    def _generate_entity_id(self) -> str:
        """Generate a unique entity ID."""
        return str(uuid.uuid4())
    
    def prepare_for_persistence(
        self, 
        entities: List[DetectedEntity], 
        context: EntityContext
    ) -> List[DetectedEntity]:
        """
        Prepare detected entities for persistence by enriching with context.
        
        Args:
            entities: List of detected entities
            context: Context information for persistence
            
        Returns:
            List of entities enriched with context
        """
        timestamp = context.timestamp or datetime.utcnow()
        
        for entity in entities:
            # Enrich with context
            entity.context = EntityContext(
                workflow_id=context.workflow_id,
                run_id=context.run_id,
                activity_id=context.activity_id,
                activity_type=context.activity_type,
                tenant_id=context.tenant_id,
                timestamp=timestamp
            )
            
            # Add persistence metadata to entity data
            entity.data = {
                **entity.data,
                '_persistence_metadata': {
                    'entity_id': entity.entity_id,
                    'entity_type': entity.entity_type,
                    'parent_id': entity.parent_id,
                    'parent_type': entity.parent_type,
                    'workflow_id': context.workflow_id,
                    'run_id': context.run_id,
                    'activity_id': context.activity_id,
                    'activity_type': context.activity_type,
                    'tenant_id': context.tenant_id,
                    'created_at': timestamp.isoformat(),
                }
            }
        
        self.logger.info(f"Prepared {len(entities)} entities for persistence")
        return entities
    
    def extract_tenant_id(self, input_data: Any) -> Optional[str]:
        """
        Extract tenant ID from input data.
        
        Args:
            input_data: Input data to extract tenant ID from
            
        Returns:
            Tenant ID if found, None otherwise
        """
        if not isinstance(input_data, dict):
            return None
        
        # Common places to find tenant ID
        tenant_keys = ['tenant_id', 'tenantId', 'tenant', 'organizationId', 'org_id']
        
        for key in tenant_keys:
            if key in input_data:
                tenant_id = input_data[key]
                if isinstance(tenant_id, str) and tenant_id.strip():
                    return tenant_id.strip()
        
        # Check in nested metadata or context
        for nested_key in ['metadata', 'context', 'headers']:
            if nested_key in input_data and isinstance(input_data[nested_key], dict):
                for key in tenant_keys:
                    if key in input_data[nested_key]:
                        tenant_id = input_data[nested_key][key]
                        if isinstance(tenant_id, str) and tenant_id.strip():
                            return tenant_id.strip()
        
        return None