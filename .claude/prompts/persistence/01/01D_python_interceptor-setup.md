# Python Interceptor Setup for Persistence

## Objective
Set up Python interceptors that automatically detect entities in workflow/activity outputs and track lifecycle events, integrating with the existing interceptor infrastructure to enable transparent persistence without code changes.

## Context
The interceptor setup must seamlessly integrate with existing workflows, automatically detecting `items`, `documents`, and `fields` keys in outputs while tracking all execution lifecycle events. This setup builds on the existing telemetry interceptors.

## Implementation Requirements

### 1. Create Persistence Detection Utilities
Create `agent/core/persistence/detection.py`:

```python
from typing import Any, Dict, List, Optional, Tuple, Set
import json
import logging
from dataclasses import dataclass
from datetime import datetime

logger = logging.getLogger(__name__)

@dataclass
class DetectedEntity:
    """Represents a detected entity from workflow/activity output"""
    entity_type: str  # 'item', 'document', 'field'
    data: Any
    parent_id: Optional[str] = None
    path: str = ""  # JSON path where found
    
class EntityDetector:
    """Detects persistable entities in workflow/activity outputs"""
    
    # Keys that trigger entity detection
    ENTITY_KEYS = {
        'items': 'item',
        'item': 'item',
        'documents': 'document',
        'document': 'document',
        'fields': 'field',
        'field': 'field',
    }
    
    # Keys to extract as metadata
    METADATA_KEYS = {
        'metadata', 'meta', 'properties', 'attributes', 'tags'
    }
    
    def __init__(self, max_depth: int = 10):
        self.max_depth = max_depth
        self.detected_entities: List[DetectedEntity] = []
    
    def detect_entities(self, data: Any) -> List[DetectedEntity]:
        """
        Detect entities in the given data structure.
        Only looks for 'items', 'documents', and 'fields' at the top level.
        If 'items' found, also checks for nested 'documents' and 'fields'.
        If 'documents' found (top-level or in items), also checks for nested 'fields'.
        """
        self.detected_entities = []
        
        if not isinstance(data, dict):
            return self.detected_entities
        
        # Process top-level entities only
        self._process_top_level(data)
        
        return self.detected_entities
    
    def _process_top_level(self, obj: Dict[str, Any]):
        """Process only top-level keys for entity detection"""
        
        # Check for top-level items
        if 'items' in obj:
            self._process_items(obj['items'])
        
        # Check for top-level documents
        if 'documents' in obj:
            self._process_documents(obj['documents'], parent_id=None)
        
        # Check for top-level fields
        if 'fields' in obj:
            self._process_fields(obj['fields'], parent_id=None, parent_type=None)
    
    def _process_items(self, items_value: Any):
        """Process items - can contain nested documents and fields"""
        if isinstance(items_value, list):
            for i, item in enumerate(items_value):
                if isinstance(item, dict):
                    item_id = item.get('id') or item.get('externalId') or f"items[{i}]"
                    
                    # Add the item
                    detected = DetectedEntity(
                        entity_type='item',
                        data=item,
                        parent_id=None,
                        path=f"items[{i}]"
                    )
                    self.detected_entities.append(detected)
                    
                    # Check for nested documents in this item
                    if 'documents' in item:
                        self._process_documents(item['documents'], parent_id=item_id)
                    
                    # Check for nested fields in this item
                    if 'fields' in item:
                        self._process_fields(item['fields'], parent_id=item_id, parent_type='item')
        
        elif isinstance(items_value, dict):
            # Single item object
            item_id = items_value.get('id') or items_value.get('externalId') or "items"
            
            detected = DetectedEntity(
                entity_type='item',
                data=items_value,
                parent_id=None,
                path="items"
            )
            self.detected_entities.append(detected)
            
            # Check for nested documents
            if 'documents' in items_value:
                self._process_documents(items_value['documents'], parent_id=item_id)
            
            # Check for nested fields
            if 'fields' in items_value:
                self._process_fields(items_value['fields'], parent_id=item_id, parent_type='item')
    
    def _process_documents(self, documents_value: Any, parent_id: Optional[str]):
        """Process documents - can contain nested fields"""
        if isinstance(documents_value, list):
            for i, document in enumerate(documents_value):
                if isinstance(document, dict):
                    doc_id = document.get('id') or document.get('externalId') or f"documents[{i}]"
                    
                    # Add the document
                    detected = DetectedEntity(
                        entity_type='document',
                        data=document,
                        parent_id=parent_id,
                        path=f"documents[{i}]"
                    )
                    self.detected_entities.append(detected)
                    
                    # Check for nested fields in this document
                    if 'fields' in document:
                        self._process_fields(document['fields'], parent_id=doc_id, parent_type='document')
        
        elif isinstance(documents_value, dict):
            # Single document object
            doc_id = documents_value.get('id') or documents_value.get('externalId') or "documents"
            
            detected = DetectedEntity(
                entity_type='document',
                data=documents_value,
                parent_id=parent_id,
                path="documents"
            )
            self.detected_entities.append(detected)
            
            # Check for nested fields
            if 'fields' in documents_value:
                self._process_fields(documents_value['fields'], parent_id=doc_id, parent_type='document')
    
    def _process_fields(self, fields_value: Any, parent_id: Optional[str], parent_type: Optional[str]):
        """Process fields - no further nesting"""
        if isinstance(fields_value, list):
            for i, field in enumerate(fields_value):
                if isinstance(field, dict):
                    detected = DetectedEntity(
                        entity_type='field',
                        data=field,
                        parent_id=parent_id,
                        path=f"fields[{i}]"
                    )
                    self.detected_entities.append(detected)
        
        elif isinstance(fields_value, dict):
            # Single field object
            detected = DetectedEntity(
                entity_type='field',
                data=fields_value,
                parent_id=parent_id,
                path="fields"
            )
            self.detected_entities.append(detected)
    
    def extract_relationships(self, entities: List[DetectedEntity]) -> Dict[str, List[str]]:
        """Extract parent-child relationships from detected entities"""
        relationships = {}
        
        for entity in entities:
            if entity.parent_id:
                if entity.parent_id not in relationships:
                    relationships[entity.parent_id] = []
                
                entity_id = entity.data.get('id') or entity.data.get('externalId')
                if entity_id:
                    relationships[entity.parent_id].append(entity_id)
        
        return relationships
    
    @staticmethod
    def prepare_for_persistence(entities: List[DetectedEntity], context: Dict[str, Any]) -> Dict[str, List]:
        """Prepare detected entities for persistence"""
        prepared = {
            'items': [],
            'documents': [],
            'fields': []
        }
        
        for entity in entities:
            # Add context to entity
            enriched = {
                **entity.data,
                'flowExecutionId': context.get('flow_execution_id'),
                'stepExecutionId': context.get('step_execution_id'),
                'tenantId': context.get('tenant_id'),
                'detectedAt': datetime.utcnow().isoformat(),
            }
            
            if entity.entity_type == 'item':
                prepared['items'].append(enriched)
            elif entity.entity_type == 'document':
                enriched['itemId'] = entity.parent_id
                prepared['documents'].append(enriched)
            elif entity.entity_type == 'field':
                enriched['documentId'] = entity.parent_id
                prepared['fields'].append(enriched)
        
        return prepared
```

### 2. Create Enhanced Persistence Interceptor
Create `agent/core/persistence/interceptor.py`:

```python
from typing import Any, Optional
from temporalio import workflow, activity
from temporalio.worker import WorkflowInboundInterceptor, ActivityInboundInterceptor
from temporalio.client import Client
import logging
import asyncio
import time
from datetime import datetime
from .detection import EntityDetector
from .signals import (
    PersistEntitiesSignal,
    RecordLifecycleSignal,
    CreateCheckpointSignal
)
from .config import persistence_config

logger = logging.getLogger(__name__)

class PersistenceWorkflowInterceptor(WorkflowInboundInterceptor):
    """Interceptor for automatic entity detection and lifecycle tracking in workflows"""
    
    def __init__(
        self,
        next: Optional[WorkflowInboundInterceptor] = None,
        temporal_client: Optional[Client] = None,
        enable_detection: bool = True,
        enable_lifecycle: bool = True,
    ):
        super().__init__(next)
        self.temporal_client = temporal_client
        self.enable_detection = enable_detection and persistence_config.enable_entity_detection
        self.enable_lifecycle = enable_lifecycle and persistence_config.enable_lifecycle_tracking
        self.detector = EntityDetector() if self.enable_detection else None
        self.execution_context = {}
    
    async def execute_workflow(self, input: Any) -> Any:
        """Execute workflow with automatic persistence"""
        info = workflow.info()
        start_time = time.time()
        
        # Build execution context
        self.execution_context = {
            'workflow_id': info.workflow_id,
            'run_id': info.run_id,
            'workflow_type': info.workflow_type,
            'flow_execution_id': f"{info.workflow_id}-{info.run_id}",
            'tenant_id': self._extract_tenant_id(input),
            'start_time': datetime.utcnow(),
        }
        
        # Record workflow start
        if self.enable_lifecycle:
            await self._send_lifecycle_signal('start', 'flow', {
                'flowId': info.workflow_type,
                'flowExecutionId': self.execution_context['flow_execution_id'],
                'tenantId': self.execution_context['tenant_id'],
                'input': input,
            })
        
        try:
            # Execute the actual workflow
            result = await super().execute_workflow(input)
            
            # Detect entities in output
            if self.enable_detection and result:
                await self._detect_and_persist_entities(result, 'workflow_output')
            
            # Record workflow completion
            if self.enable_lifecycle:
                duration = int((time.time() - start_time) * 1000)
                await self._send_lifecycle_signal('complete', 'flow', {
                    'flowExecutionId': self.execution_context['flow_execution_id'],
                    'output': result,
                    'metrics': {
                        'duration': duration,
                        'stepCount': self.execution_context.get('step_count', 0),
                        'completedSteps': self.execution_context.get('completed_steps', 0),
                    }
                })
            
            return result
            
        except Exception as e:
            # Record workflow error
            if self.enable_lifecycle:
                await self._send_lifecycle_signal('error', 'flow', {
                    'flowExecutionId': self.execution_context['flow_execution_id'],
                    'error': {
                        'type': type(e).__name__,
                        'message': str(e),
                    }
                })
            raise
    
    async def _detect_and_persist_entities(self, data: Any, source: str):
        """Detect and persist entities from data"""
        try:
            entities = self.detector.detect_entities(data)
            
            if entities:
                logger.info(f"Detected {len(entities)} entities from {source}")
                
                # Group by entity type
                by_type = {}
                for entity in entities:
                    if entity.entity_type not in by_type:
                        by_type[entity.entity_type] = []
                    by_type[entity.entity_type].append(entity)
                
                # Send persistence signals
                for entity_type, entity_list in by_type.items():
                    prepared = EntityDetector.prepare_for_persistence(
                        entity_list, 
                        self.execution_context
                    )
                    
                    for key, items in prepared.items():
                        if items:
                            signal = PersistEntitiesSignal(
                                entities=items,
                                entity_type=key,
                                flow_execution_id=self.execution_context['flow_execution_id'],
                                step_execution_id=self.execution_context.get('current_step_id'),
                                tenant_id=self.execution_context['tenant_id'],
                            )
                            
                            await self._send_signal(signal)
                            
        except Exception as e:
            logger.error(f"Failed to detect/persist entities: {e}")
    
    async def _send_lifecycle_signal(self, event_type: str, target_type: str, data: Dict[str, Any]):
        """Send lifecycle tracking signal"""
        try:
            signal = RecordLifecycleSignal(
                event_type=event_type,
                target_type=target_type,
                target_id=data.get('flowExecutionId') or data.get('stepExecutionId'),
                flow_id=data.get('flowId'),
                data=data,
            )
            
            await self._send_signal(signal)
            
        except Exception as e:
            logger.error(f"Failed to send lifecycle signal: {e}")
    
    async def _send_signal(self, signal: Any):
        """Send signal to persistence workflow"""
        try:
            handle = self.temporal_client.get_workflow_handle(
                workflow_id=persistence_config.workflow_id
            )
            
            signal_name = None
            if isinstance(signal, PersistEntitiesSignal):
                signal_name = persistence_config.SIGNAL_PERSIST_ENTITIES
            elif isinstance(signal, RecordLifecycleSignal):
                signal_name = persistence_config.SIGNAL_RECORD_LIFECYCLE
            elif isinstance(signal, CreateCheckpointSignal):
                signal_name = persistence_config.SIGNAL_CREATE_CHECKPOINT
            
            if signal_name:
                await handle.signal(signal_name, signal)
                
        except Exception as e:
            logger.error(f"Failed to send signal to persistence workflow: {e}")
    
    def _extract_tenant_id(self, input: Any) -> str:
        """Extract tenant ID from workflow input"""
        if isinstance(input, dict):
            return (
                input.get('tenantId') or 
                input.get('tenant_id') or 
                input.get('tenant', {}).get('id') or
                'unknown'
            )
        return 'unknown'

class PersistenceActivityInterceptor(ActivityInboundInterceptor):
    """Interceptor for automatic entity detection and lifecycle tracking in activities"""
    
    def __init__(
        self,
        next: Optional[ActivityInboundInterceptor] = None,
        temporal_client: Optional[Client] = None,
        enable_detection: bool = True,
        enable_lifecycle: bool = True,
    ):
        super().__init__(next)
        self.temporal_client = temporal_client
        self.enable_detection = enable_detection and persistence_config.enable_entity_detection
        self.enable_lifecycle = enable_lifecycle and persistence_config.enable_lifecycle_tracking
        self.detector = EntityDetector() if self.enable_detection else None
    
    async def execute_activity(self, input: Any) -> Any:
        """Execute activity with automatic persistence"""
        info = activity.info()
        start_time = time.time()
        
        # Build execution context
        context = {
            'activity_id': info.activity_id,
            'activity_type': info.activity_type,
            'workflow_id': info.workflow_id,
            'workflow_run_id': info.workflow_run_id,
            'flow_execution_id': f"{info.workflow_id}-{info.workflow_run_id}",
            'step_execution_id': f"{info.activity_id}-{info.attempt}",
            'tenant_id': self._extract_tenant_id(input),
            'attempt': info.attempt,
        }
        
        # Record activity start
        if self.enable_lifecycle:
            await self._send_lifecycle_signal('start', 'step', {
                'stepExecutionId': context['step_execution_id'],
                'flowExecutionId': context['flow_execution_id'],
                'stepName': info.activity_type,
                'activityType': info.activity_type,
                'input': input,
                'attempt': info.attempt,
            })
        
        try:
            # Execute the actual activity
            result = await super().execute_activity(input)
            
            # Detect entities in output
            if self.enable_detection and result:
                entities = self.detector.detect_entities(result)
                
                if entities:
                    await self._persist_entities(entities, context)
            
            # Record activity completion
            if self.enable_lifecycle:
                duration = int((time.time() - start_time) * 1000)
                await self._send_lifecycle_signal('complete', 'step', {
                    'stepExecutionId': context['step_execution_id'],
                    'output': result,
                    'duration': duration,
                })
            
            return result
            
        except Exception as e:
            # Record activity error
            if self.enable_lifecycle:
                await self._send_lifecycle_signal('error', 'step', {
                    'stepExecutionId': context['step_execution_id'],
                    'error': {
                        'type': type(e).__name__,
                        'message': str(e),
                    }
                })
            raise
    
    async def _persist_entities(self, entities: List, context: Dict[str, Any]):
        """Persist detected entities"""
        # Similar to workflow interceptor
        pass
    
    async def _send_lifecycle_signal(self, event_type: str, target_type: str, data: Dict[str, Any]):
        """Send lifecycle tracking signal"""
        # Similar to workflow interceptor
        pass
    
    def _extract_tenant_id(self, input: Any) -> str:
        """Extract tenant ID from activity input"""
        # Similar to workflow interceptor
        pass
```

### 3. Create Interceptor Registration
Create `agent/core/persistence/register.py`:

```python
from typing import Optional, List, Type
from temporalio.worker import Interceptor
from temporalio.client import Client
from .interceptor import PersistenceWorkflowInterceptor, PersistenceActivityInterceptor
from .config import persistence_config
import logging

logger = logging.getLogger(__name__)

class PersistenceInterceptor(Interceptor):
    """Main persistence interceptor that creates workflow and activity interceptors"""
    
    def __init__(
        self,
        temporal_client: Optional[Client] = None,
        enable_detection: bool = None,
        enable_lifecycle: bool = None,
        enable_checkpointing: bool = None,
    ):
        self.temporal_client = temporal_client
        self.enable_detection = (
            enable_detection if enable_detection is not None 
            else persistence_config.enable_entity_detection
        )
        self.enable_lifecycle = (
            enable_lifecycle if enable_lifecycle is not None
            else persistence_config.enable_lifecycle_tracking
        )
        self.enable_checkpointing = (
            enable_checkpointing if enable_checkpointing is not None
            else persistence_config.enable_checkpointing
        )
        
        # Start persistence workflow if not running
        if self.temporal_client:
            asyncio.create_task(self._ensure_persistence_workflow())
    
    async def _ensure_persistence_workflow(self):
        """Ensure persistence workflow is running"""
        try:
            handle = self.temporal_client.get_workflow_handle(
                workflow_id=persistence_config.workflow_id
            )
            
            # Check if workflow is running
            try:
                await handle.describe()
                logger.info("Persistence workflow is already running")
            except Exception:
                # Start the workflow
                from .workflow import PersistenceWorkflow
                
                await self.temporal_client.start_workflow(
                    PersistenceWorkflow.run,
                    id=persistence_config.workflow_id,
                    task_queue=persistence_config.task_queue,
                    **persistence_config.to_workflow_options()
                )
                logger.info("Started persistence workflow")
                
        except Exception as e:
            logger.error(f"Failed to ensure persistence workflow: {e}")
    
    def workflow_interceptor_class(
        self,
        input: WorkflowInboundInterceptor
    ) -> Optional[Type[WorkflowInboundInterceptor]]:
        """Return persistence workflow interceptor"""
        
        class ConfiguredPersistenceWorkflowInterceptor(PersistenceWorkflowInterceptor):
            def __init__(self, next=None):
                super().__init__(
                    next=next,
                    temporal_client=self.temporal_client,
                    enable_detection=self.enable_detection,
                    enable_lifecycle=self.enable_lifecycle,
                )
        
        return ConfiguredPersistenceWorkflowInterceptor
    
    def activity_interceptor_class(
        self,
        input: ActivityInboundInterceptor
    ) -> Optional[Type[ActivityInboundInterceptor]]:
        """Return persistence activity interceptor"""
        
        class ConfiguredPersistenceActivityInterceptor(PersistenceActivityInterceptor):
            def __init__(self, next=None):
                super().__init__(
                    next=next,
                    temporal_client=self.temporal_client,
                    enable_detection=self.enable_detection,
                    enable_lifecycle=self.enable_lifecycle,
                )
        
        return ConfiguredPersistenceActivityInterceptor

def register_persistence_interceptor(
    client: Client,
    **kwargs
) -> PersistenceInterceptor:
    """Register persistence interceptor with worker"""
    
    interceptor = PersistenceInterceptor(
        temporal_client=client,
        **kwargs
    )
    
    logger.info(
        f"Registered persistence interceptor - "
        f"Detection: {interceptor.enable_detection}, "
        f"Lifecycle: {interceptor.enable_lifecycle}, "
        f"Checkpointing: {interceptor.enable_checkpointing}"
    )
    
    return interceptor
```

## Acceptance Criteria

1. **Entity Detection**
   - [ ] Detects `items`, `documents`, `fields` at top level only
   - [ ] Detects nested `documents` and `fields` within `items`
   - [ ] Detects nested `fields` within `documents` (at any level)
   - [ ] Handles both single entities and arrays
   - [ ] Maintains proper parent-child relationships
   - [ ] Ignores entity keys at incorrect nesting levels

2. **Lifecycle Tracking**
   - [ ] Captures workflow start/complete/error
   - [ ] Captures activity start/complete/error
   - [ ] Records timing and metrics
   - [ ] Handles retry attempts

3. **Interceptor Integration**
   - [ ] Seamless integration with existing interceptors
   - [ ] No code changes required in workflows
   - [ ] Configurable via environment variables
   - [ ] Graceful handling of errors

4. **Signal Communication**
   - [ ] Sends signals to persistence workflow
   - [ ] Batches entities efficiently
   - [ ] Handles connection failures gracefully

## Testing Requirements

1. **Detection Tests**
   ```python
   def test_entity_detection_top_level_only():
       detector = EntityDetector()
       
       # Test top-level detection with proper nesting
       data = {
           'items': [
               {
                   'id': 'item1',
                   'documents': [
                       {'id': 'doc1', 'fields': [{'key': 'amount', 'value': 100}]}
                   ],
                   'fields': [{'key': 'status', 'value': 'active'}]
               }
           ],
           'documents': [
               {'id': 'doc2', 'fields': [{'key': 'type', 'value': 'invoice'}]}
           ],
           'fields': [
               {'key': 'global_setting', 'value': 'enabled'}
           ]
       }
       entities = detector.detect_entities(data)
       assert len(entities) == 7  # 1 item, 2 documents, 4 fields
       
       # Test that nested keys at wrong levels are ignored
       data_ignored = {
           'items': [
               {
                   'id': 'item1',
                   'nested_object': {
                       'items': [{'id': 'should_be_ignored'}],  # Nested items should be ignored
                       'documents': [{'id': 'also_ignored'}]     # Too deep
                   }
               }
           ]
       }
       entities = detector.detect_entities(data_ignored)
       assert len(entities) == 1  # Only the top-level item
   
   def test_lifecycle_tracking():
       interceptor = PersistenceWorkflowInterceptor()
       # Test lifecycle signal generation
   ```

2. **Integration Tests**
   - Test with sample workflows
   - Verify entity persistence
   - Check lifecycle recording
   - Test error scenarios

3. **Performance Tests**
   - Measure interceptor overhead
   - Test with large data structures
   - Verify no memory leaks

## Dependencies
- temporalio SDK
- Python dataclasses
- asyncio for async operations

## Notes
- Consider caching detected schemas for performance
- Add sampling for high-frequency workflows
- Implement circuit breaker for persistence workflow
- Consider adding entity validation before persistence
- Add metrics for detection success rate