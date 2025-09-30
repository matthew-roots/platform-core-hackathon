"""
Persistence interceptor system for entity detection and lifecycle tracking.

This module provides interceptors that automatically detect and capture entities
(items, documents, fields) and lifecycle events from all workflow and activity
executions for persistence.
"""

import json
import logging
import uuid
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Set, Union

from temporalio import activity, workflow
from temporalio.worker import (
    ActivityInboundInterceptor,
    ExecuteActivityInput,
    WorkflowInboundInterceptor,
    ExecuteWorkflowInput,
    WorkflowOutboundInterceptor,
    StartActivityInput,
)
from temporalio.common import RetryPolicy
from temporalio.exceptions import TemporalError

# Forward declaration to avoid circular imports
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .persistence import PersistenceConfig

# Import for runtime expression arguments
from dsl.classes import RuntimeExpressionArg


@dataclass
class EntityDetectionResult:
    """
    Result of entity detection containing all detected entities and relationships.
    """

    entities: List[Dict[str, Any]]
    total_count: int
    entity_counts: Dict[str, int]
    relationships: List[Dict[str, Any]]
    context: Dict[str, Any]

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for serialization."""
        return {
            "entities": self.entities,
            "total_count": self.total_count,
            "entity_counts": self.entity_counts,
            "relationships": self.relationships,
            "context": self.context,
        }


class EntityDetector:
    """
    Detects entities in workflow/activity outputs for persistence.

    Looks for specific keys at the top level and nested levels:
    - 'items': Top-level only, can contain nested 'documents' and 'fields'
    - 'documents': Top-level or nested in 'items', can contain nested 'fields'
    - 'fields': Top-level, nested in 'items', or nested in 'documents'
    """

    ENTITY_KEYS: Set[str] = {"items", "documents", "fields"}
    MAX_SERIALIZATION_SIZE = 50000  # 50KB limit for safe serialization

    def __init__(self, logger: Optional[logging.Logger] = None):
        self.logger = logger or logging.getLogger(__name__)

    def detect_entities(
        self, output: Any, context: Optional[Dict[str, Any]] = None
    ) -> EntityDetectionResult:
        """
        Detect entities in the given output.

        Args:
            output: The output data to scan for entities
            context: Additional context information

        Returns:
            EntityDetectionResult with detected entities and relationships
        """
        if not isinstance(output, dict):
            return EntityDetectionResult(
                entities=[],
                total_count=0,
                entity_counts={},
                relationships=[],
                context=context or {},
            )

        entities = []
        relationships = []
        entity_counts = {"items": 0, "documents": 0, "fields": 0}

        # Check for top-level entity keys
        for key in self.ENTITY_KEYS:
            if key in output:
                self.logger.debug(f"Found top-level entity key: {key}")
                detected = self._extract_entities(key, output[key])
                entities.extend(detected["entities"])
                relationships.extend(detected["relationships"])
                entity_counts[key] += detected["count"]

        return EntityDetectionResult(
            entities=entities,
            total_count=len(entities),
            entity_counts=entity_counts,
            relationships=relationships,
            context=context or {},
        )

    def _extract_entities(
        self,
        entity_type: str,
        data: Any,
        parent_id: Optional[str] = None,
        parent_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Extract entities from data with proper parent-child relationships.

        Args:
            entity_type: Type of entity ('items', 'documents', 'fields')
            data: The entity data
            parent_id: ID of parent entity if this is nested
            parent_type: Type of parent entity if this is nested

        Returns:
            Dictionary with entities, relationships, and count
        """
        entities = []
        relationships = []
        count = 0

        if not isinstance(data, (list, dict)):
            return {
                "entities": entities,
                "relationships": relationships,
                "count": count,
            }

        # Handle list of entities
        if isinstance(data, list):
            for item in data:
                if isinstance(item, dict):
                    entity_id = self._get_or_generate_entity_id(item)
                    entity = self._create_entity(
                        entity_type=entity_type,
                        entity_id=entity_id,
                        data=item,
                        parent_id=parent_id,
                        parent_type=parent_type,
                    )
                    entities.append(entity)
                    count += 1

                    # Track parent-child relationship
                    if parent_id:
                        relationships.append(
                            {
                                "parent_id": parent_id,
                                "parent_type": parent_type,
                                "child_id": entity_id,
                                "child_type": entity_type,
                            }
                        )

                    # Check for nested entities in this item
                    nested_result = self._check_for_nested_entities(
                        item, entity_id, entity_type
                    )
                    entities.extend(nested_result["entities"])
                    relationships.extend(nested_result["relationships"])
                    count += nested_result["count"]

        # Handle single entity (dict)
        elif isinstance(data, dict):
            entity_id = self._get_or_generate_entity_id(data)
            entity = self._create_entity(
                entity_type=entity_type,
                entity_id=entity_id,
                data=data,
                parent_id=parent_id,
                parent_type=parent_type,
            )
            entities.append(entity)
            count += 1

            # Track parent-child relationship
            if parent_id:
                relationships.append(
                    {
                        "parent_id": parent_id,
                        "parent_type": parent_type,
                        "child_id": entity_id,
                        "child_type": entity_type,
                    }
                )

            # Check for nested entities
            nested_result = self._check_for_nested_entities(
                data, entity_id, entity_type
            )
            entities.extend(nested_result["entities"])
            relationships.extend(nested_result["relationships"])
            count += nested_result["count"]

        return {"entities": entities, "relationships": relationships, "count": count}

    def _check_for_nested_entities(
        self, data: Dict[str, Any], parent_id: str, parent_type: str
    ) -> Dict[str, Any]:
        """
        Check for nested entity keys within an entity.

        Args:
            data: The entity data to check
            parent_id: ID of the parent entity
            parent_type: Type of the parent entity

        Returns:
            Dictionary with nested entities, relationships, and count
        """
        entities = []
        relationships = []
        count = 0

        # Define what can be nested in what
        allowed_nested = {
            "items": {"documents", "fields"},
            "documents": {"fields"},
            "fields": set(),  # fields can't contain other entities
        }

        allowed_keys = allowed_nested.get(parent_type, set())

        for key in allowed_keys:
            if key in data:
                self.logger.debug(
                    f"Found nested {key} in {parent_type} entity {parent_id}"
                )
                nested_result = self._extract_entities(
                    key, data[key], parent_id, parent_type
                )
                entities.extend(nested_result["entities"])
                relationships.extend(nested_result["relationships"])
                count += nested_result["count"]

        return {"entities": entities, "relationships": relationships, "count": count}

    def _get_or_generate_entity_id(self, data: Dict[str, Any]) -> str:
        """Get existing entity ID or generate a new one."""
        # Common ID field names
        id_fields = ["id", "_id", "entity_id", "uuid", "guid"]

        for field in id_fields:
            if field in data and data[field]:
                return str(data[field])

        # Generate new UUID if no ID found
        return str(uuid.uuid4())

    def _create_entity(
        self,
        entity_type: str,
        entity_id: str,
        data: Dict[str, Any],
        parent_id: Optional[str] = None,
        parent_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Create an entity with metadata."""
        # Create a copy of data to avoid modifying original
        entity_data = dict(data)

        # Ensure entity has an ID
        if "id" not in entity_data:
            entity_data["id"] = entity_id

        # Safe serialization with size limit
        serialized_data = self._safe_serialize(entity_data)

        return {
            "entity_type": entity_type,
            "entity_id": entity_id,
            "data": serialized_data,
            "parent_id": parent_id,
            "parent_type": parent_type,
            "size_bytes": len(json.dumps(serialized_data, default=str)),
        }

    def _safe_serialize(self, data: Any) -> Any:
        """Safely serialize data with size limits and truncation."""
        try:
            # First attempt to serialize to check size
            serialized = json.dumps(data, default=str)

            if len(serialized) <= self.MAX_SERIALIZATION_SIZE:
                return data

            # If too large, truncate the data
            self.logger.warning(
                f"Entity data too large ({len(serialized)} bytes), truncating"
            )

            if isinstance(data, dict):
                # Keep essential fields and truncate others
                essential_fields = {"id", "_id", "entity_id", "name", "title", "type"}
                truncated = {}

                for key, value in data.items():
                    if key in essential_fields:
                        truncated[key] = value
                    elif (
                        len(json.dumps(truncated, default=str))
                        < self.MAX_SERIALIZATION_SIZE // 2
                    ):
                        # Add non-essential fields if we have space
                        truncated[key] = self._truncate_value(value)

                truncated["_truncated"] = True
                truncated["_original_size"] = len(serialized)
                return truncated

            # For non-dict data, convert to string and truncate
            str_data = str(data)
            if len(str_data) > self.MAX_SERIALIZATION_SIZE:
                str_data = (
                    str_data[: self.MAX_SERIALIZATION_SIZE - 100] + "...[truncated]"
                )

            return {
                "_truncated": True,
                "_original_type": type(data).__name__,
                "_value": str_data,
                "_original_size": len(serialized),
            }

        except Exception as e:
            self.logger.warning(f"Failed to serialize entity data: {e}")
            return {
                "_serialization_error": str(e),
                "_original_type": type(data).__name__,
                "_value": str(data)[:1000] if data else None,
            }

    def _truncate_value(self, value: Any) -> Any:
        """Truncate individual values to reasonable sizes."""
        if isinstance(value, str) and len(value) > 1000:
            return value[:1000] + "...[truncated]"
        elif isinstance(value, (list, tuple)) and len(value) > 10:
            return list(value[:10]) + ["...[truncated]"]
        elif isinstance(value, dict) and len(value) > 20:
            # Keep first 20 items
            items = list(value.items())[:20]
            result = dict(items)
            result["_truncated"] = True
            return result
        return value

    def extract_organization_id(self, input_data: Any) -> Optional[str]:
        """
        Extract organization ID from input data.

        Args:
            input_data: Input data to extract organization ID from

        Returns:
            Organization ID if found, None otherwise
        """
        if not isinstance(input_data, dict):
            return None

        # Common places to find organization ID
        org_keys = ["organization_id", "organizationId", "org_id", "organisation_id"]

        for key in org_keys:
            if key in input_data:
                org_id = input_data[key]
                if isinstance(org_id, str) and org_id.strip():
                    return org_id.strip()

        # Check in nested metadata or context
        for nested_key in ["metadata", "context", "headers"]:
            if nested_key in input_data and isinstance(input_data[nested_key], dict):
                for key in org_keys:
                    if key in input_data[nested_key]:
                        org_id = input_data[nested_key][key]
                        if isinstance(org_id, str) and org_id.strip():
                            return org_id.strip()

        return None


class PersistenceWorkflowInterceptor(WorkflowInboundInterceptor):
    """
    Workflow interceptor that tracks workflow lifecycle events and detects entities.

    Automatically captures:
    - Workflow start, completion, and failure events
    - Entity detection in workflow outputs
    - Sends signals to persistence workflow for processing
    """

    def __init__(
        self,
        next_interceptor: WorkflowInboundInterceptor,
        config: Optional["PersistenceConfig"] = None,
    ):
        super().__init__(next_interceptor)
        self.logger = workflow.logger
        self.entity_detector = EntityDetector(self.logger)
        # Import at runtime to avoid circular import
        if config is None:
            from .persistence import PersistenceConfig

            self.config = PersistenceConfig()
        else:
            self.config = config

        # Workflow-specific instance variables - safe for concurrent workflows
        self.flow_execution_id: Optional[str] = None
        self.flow_id: Optional[str] = None
        self.organization_id: Optional[str] = None

    async def execute_workflow(self, input: ExecuteWorkflowInput) -> Any:
        """
        Intercept workflow execution to track lifecycle and detect entities.
        """
        workflow_info = workflow.info()

        # Set workflow-specific instance variables (safe for concurrent executions)
        self.organization_id = self._extract_organization_id(input.args)
        self.flow_id = self._extract_flow_id(input.args)  # The flow template ID
        self.flow_execution_id = str(
            uuid.uuid4()
        )  # Always generate a unique execution ID

        # Keep local variables for backward compatibility
        organization_id = self.organization_id
        flow_id = self.flow_id  # The flow template ID
        flow_execution_id = self.flow_execution_id  # The unique execution ID
        start_time = datetime.utcnow()

        # No need for search attributes or global mapping - use outbound interceptor for propagation
        # The outbound interceptor will inject flow_execution_id into activity arguments

        # Log workflow start
        self.logger.info(
            f"Starting workflow {workflow_info.workflow_type} "
            f"(id: {workflow_info.workflow_id}, run: {workflow_info.run_id}) "
            f"with flow_execution_id: {self.flow_execution_id}"
        )

        # Send workflow start signal to persistence workflow
        await self._send_lifecycle_signal(
            event_type="workflow_start",
            workflow_id=workflow_info.workflow_id,
            run_id=workflow_info.run_id,
            organization_id=organization_id,
            flow_id=flow_id,
            timestamp=start_time,
            data={
                "workflow_type": workflow_info.workflow_type,
                "task_queue": workflow_info.task_queue,
                "input_args": self._safe_serialize_args(input.args),
                "workflow_execution_timeout": str(
                    getattr(workflow_info, "execution_timeout", None)
                ),
                "workflow_run_timeout": str(
                    getattr(workflow_info, "run_timeout", None)
                ),
            },
        )

        try:
            # Execute the actual workflow
            result = await super().execute_workflow(input)
            end_time = datetime.utcnow()
            duration = (end_time - start_time).total_seconds()

            # Detect entities in the result
            detection_context = {
                "workflow_id": workflow_info.workflow_id,
                "run_id": workflow_info.run_id,
                "organization_id": organization_id,
                "workflow_type": workflow_info.workflow_type,
                "detection_timestamp": end_time.isoformat(),
            }

            entity_result = self.entity_detector.detect_entities(
                result, detection_context
            )

            if entity_result.total_count > 0:
                # Send entities to persistence workflow
                await self._send_entities_signal(
                    entity_result, workflow_info, organization_id
                )

            # Send workflow completion signal
            await self._send_lifecycle_signal(
                event_type="workflow_complete",
                workflow_id=workflow_info.workflow_id,
                run_id=workflow_info.run_id,
                organization_id=organization_id,
                flow_id=flow_id,
                timestamp=end_time,
                data={
                    "result": self._safe_serialize_result(result),
                    "duration_seconds": duration,
                    "entities_detected": entity_result.total_count,
                    "entity_counts": entity_result.entity_counts,
                    "relationships_count": len(entity_result.relationships),
                },
            )

            # No cleanup needed - instance variables are automatically garbage collected

            return result

        except Exception as error:
            end_time = datetime.utcnow()
            duration = (end_time - start_time).total_seconds()

            # Send workflow error signal
            await self._send_lifecycle_signal(
                event_type="workflow_error",
                workflow_id=workflow_info.workflow_id,
                run_id=workflow_info.run_id,
                organization_id=organization_id,
                flow_id=flow_id,
                timestamp=end_time,
                data={
                    "error": str(error),
                    "error_type": type(error).__name__,
                    "duration_seconds": duration,
                    "is_temporal_error": isinstance(error, TemporalError),
                },
            )

            # No cleanup needed - instance variables are automatically garbage collected

            raise

    def _extract_organization_id(self, args: tuple) -> Optional[str]:
        """Extract organization ID from workflow arguments."""
        if not args:
            return None

        # Check top-level attributes first (e.g., EncoreRunWorkflowInput)
        if hasattr(args[0], "organization_id") and args[0].organization_id:
            return args[0].organization_id
        if hasattr(args[0], "organizationId") and args[0].organizationId:
            return args[0].organizationId

        # Check in variables.$execution (e.g., DSLInput)
        if hasattr(args[0], "variables") and isinstance(args[0].variables, dict):
            execution_meta = args[0].variables.get(RuntimeExpressionArg.EXECUTION.value, {})
            # Check both camelCase and snake_case
            if "organizationId" in execution_meta:
                return execution_meta["organizationId"]
            if "organization_id" in execution_meta:
                return execution_meta["organization_id"]

        # Check in plain dict args with $execution (e.g., custom module workflows)
        if isinstance(args[0], dict) and RuntimeExpressionArg.EXECUTION.value in args[0]:
            execution_meta = args[0][RuntimeExpressionArg.EXECUTION.value]
            if "organizationId" in execution_meta:
                return execution_meta["organizationId"]
            if "organization_id" in execution_meta:
                return execution_meta["organization_id"]

        return None

    def _extract_flow_id(self, args: tuple) -> Optional[str]:
        """Extract flow ID from workflow arguments."""
        if not args:
            return None

        # Check top-level attributes first (e.g., EncoreRunWorkflowInput)
        if hasattr(args[0], "flow_id") and args[0].flow_id:
            return args[0].flow_id
        if hasattr(args[0], "flowId") and args[0].flowId:
            return args[0].flowId

        # Check in variables.$execution (e.g., DSLInput)
        if hasattr(args[0], "variables") and isinstance(args[0].variables, dict):
            execution_meta = args[0].variables.get(RuntimeExpressionArg.EXECUTION.value, {})
            # Check both camelCase and snake_case
            if "flowId" in execution_meta:
                return execution_meta["flowId"]
            if "flow_id" in execution_meta:
                return execution_meta["flow_id"]

        # Check in plain dict args with $execution (e.g., custom module workflows)
        if isinstance(args[0], dict) and RuntimeExpressionArg.EXECUTION.value in args[0]:
            execution_meta = args[0][RuntimeExpressionArg.EXECUTION.value]
            if "flowId" in execution_meta:
                return execution_meta["flowId"]
            if "flow_id" in execution_meta:
                return execution_meta["flow_id"]

        return None

    def _safe_serialize_args(self, args: tuple) -> List[Any]:
        """Safely serialize workflow arguments."""
        if not args:
            return []

        serialized_args = []
        for i, arg in enumerate(args):
            try:
                # Use entity detector's safe serialization
                serialized_arg = self.entity_detector._safe_serialize(arg)
                serialized_args.append(serialized_arg)
            except Exception as e:
                self.logger.warning(f"Failed to serialize argument {i}: {e}")
                serialized_args.append(
                    {
                        "_serialization_error": str(e),
                        "_type": type(arg).__name__,
                        "_index": i,
                    }
                )

        return serialized_args

    def _safe_serialize_result(self, result: Any) -> Any:
        """Safely serialize workflow result."""
        return self.entity_detector._safe_serialize(result)

    async def _send_lifecycle_signal(
        self,
        event_type: str,
        workflow_id: str,
        run_id: str,
        organization_id: Optional[str],
        flow_id: Optional[str],
        timestamp: datetime,
        data: Dict[str, Any],
    ) -> None:
        """Send lifecycle event signal to persistence workflow."""
        if not self.config.lifecycle_tracking_enabled:
            return

        try:
            signal_data = {
                "event_type": event_type,
                "workflow_id": workflow_id,
                "run_id": run_id,
                "organization_id": organization_id,
                "flow_id": flow_id,
                "flow_execution_id": self.flow_execution_id,  # Always use flow_execution_id
                "timestamp": timestamp.isoformat(),
                "data": data,
            }

            # Get the persistence workflow ID
            persistence_workflow_id = getattr(self, "persistence_workflow_id", None)
            if not persistence_workflow_id:
                persistence_workflow_id = (
                    self.config.persistence_workflow_id or "persistence-workflow"
                )

            # The key insight: in time-skipping environments, we need to signal within the same environment context
            # rather than trying to create external connections
            try:
                current_info = workflow.info()
                is_test_env = (
                    "test" in current_info.task_queue.lower()
                    or "test" in persistence_workflow_id.lower()
                    or "worker" in current_info.task_queue.lower()
                    or "collector" in persistence_workflow_id.lower()
                    or current_info.namespace == "default"
                )

                if is_test_env:
                    # For time-skipping test environments, use activity to signal
                    # Activities can access the worker client in test environments
                    try:
                        # Execute signaling as an activity - activities have access to worker client
                        await workflow.execute_activity(
                            "_signal_persistence_workflow",
                            {
                                "signal_type": "track_lifecycle",
                                "persistence_workflow_id": persistence_workflow_id,
                                "signal_data": signal_data,
                                "workflow_class": getattr(
                                    self.config,
                                    "persistence_workflow_class",
                                    "PersistenceCollectorWorkflow",
                                ),
                                "task_queue": getattr(
                                    self.config,
                                    "persistence_workflow_task_queue",
                                    "persistence-queue",
                                ),
                            },
                            start_to_close_timeout=timedelta(seconds=10),
                        )
                        self.logger.debug(
                            f"Test environment signal sent via activity to {persistence_workflow_id}"
                        )
                    except Exception as test_error:
                        self.logger.error(
                            f"Activity-based signaling failed in test environment: {test_error}"
                        )
                        # Re-raise to properly handle signaling failures
                        raise
                else:
                    # Production environment - use standard external workflow handle
                    collector_handle = workflow.get_external_workflow_handle(
                        persistence_workflow_id
                    )
                    # Pass arguments directly, not wrapped in args
                    await collector_handle.signal(
                        "track_lifecycle",
                        signal_data["event_type"],
                        signal_data["workflow_id"],
                        None,  # step_id
                        "active",  # status
                        signal_data,  # metadata contains all the data
                    )
                    self.logger.debug(
                        f"Successfully sent lifecycle signal to {persistence_workflow_id}"
                    )

            except Exception as signal_error:
                # Signaling failure is critical - re-raise
                self.logger.error(
                    f"Failed to send lifecycle signal to {persistence_workflow_id}: {signal_error}"
                )
                raise

        except Exception as e:
            # Signaling failure needs to be visible
            self.logger.error(f"Failed to send lifecycle signal: {e}")
            raise

    async def _send_entities_signal(
        self,
        entity_result: EntityDetectionResult,
        workflow_info: Any,
        organization_id: Optional[str],
    ) -> None:
        """Send detected entities signal to persistence workflow."""
        if not self.config.entity_detection_enabled:
            return

        try:
            signal_data = {
                "entities": entity_result.entities,
                "total_count": entity_result.total_count,
                "entity_counts": entity_result.entity_counts,
                "relationships": entity_result.relationships,
                "context": {
                    **entity_result.context,
                    "workflow_id": workflow_info.workflow_id,
                    "run_id": workflow_info.run_id,
                    "workflow_type": workflow_info.workflow_type,
                    "organization_id": organization_id,
                    "task_queue": workflow_info.task_queue,
                },
            }

            # Get the persistence workflow ID
            persistence_workflow_id = getattr(self, "persistence_workflow_id", None)
            if not persistence_workflow_id:
                persistence_workflow_id = (
                    self.config.persistence_workflow_id or "persistence-workflow"
                )

            # Use same approach as lifecycle signals
            try:
                current_info = workflow.info()
                is_test_env = (
                    "test" in current_info.task_queue.lower()
                    or "test" in persistence_workflow_id.lower()
                    or "worker" in current_info.task_queue.lower()
                    or "collector" in persistence_workflow_id.lower()
                    or current_info.namespace == "default"
                )

                if is_test_env:
                    # For time-skipping test environments, use activity to signal
                    try:
                        await workflow.execute_activity(
                            "_signal_persistence_workflow",
                            {
                                "signal_type": "persist_entities",
                                "persistence_workflow_id": persistence_workflow_id,
                                "signal_data": signal_data,
                                "workflow_class": getattr(
                                    self.config,
                                    "persistence_workflow_class",
                                    "PersistenceCollectorWorkflow",
                                ),
                                "task_queue": getattr(
                                    self.config,
                                    "persistence_workflow_task_queue",
                                    "persistence-queue",
                                ),
                            },
                            start_to_close_timeout=timedelta(seconds=10),
                        )
                        self.logger.debug(
                            f"Test environment entities signal sent via activity to {persistence_workflow_id}"
                        )
                    except Exception as test_error:
                        self.logger.error(
                            f"Activity-based entities signaling failed in test environment: {test_error}"
                        )
                        # Re-raise to properly handle signaling failures
                        raise
                else:
                    # Production environment - use standard external workflow handle
                    collector_handle = workflow.get_external_workflow_handle(
                        persistence_workflow_id
                    )
                    # Pass arguments directly, not wrapped in args
                    await collector_handle.signal(
                        "persist_entities",
                        "persist_items",  # operation type
                        signal_data["entities"],  # entities
                        signal_data.get("context"),  # metadata
                    )
                    self.logger.debug(
                        f"Successfully sent entities signal to {persistence_workflow_id}"
                    )

            except Exception as signal_error:
                # Signaling failure is critical - re-raise
                self.logger.error(
                    f"Failed to send entities signal to {persistence_workflow_id}: {signal_error}"
                )
                raise

        except Exception as e:
            # Signaling failure needs to be visible
            self.logger.error(f"Failed to send entities signal: {e}")
            raise


class PersistenceActivityInterceptor(ActivityInboundInterceptor):
    """
    Activity interceptor that tracks activity lifecycle events and detects entities.

    Automatically captures:
    - Activity start, completion, failure, and cancellation events
    - Entity detection in activity outputs
    - Sends signals to persistence workflow for processing
    """

    def __init__(
        self,
        next_interceptor: ActivityInboundInterceptor,
        persistence_workflow_id: Optional[str] = None,
    ):
        super().__init__(next_interceptor)
        self.logger = logging.getLogger(__name__)
        self.entity_detector = EntityDetector(self.logger)
        self.persistence_workflow_id = persistence_workflow_id or os.getenv(
            "PERSISTENCE_WORKFLOW_ID", "persistence-workflow"
        )
        # Track step execution IDs for activities
        self._step_execution_ids: Dict[str, str] = {}

    async def execute_activity(self, input: ExecuteActivityInput) -> Any:
        """
        Intercept activity execution to track lifecycle and detect entities.
        """
        print(f"🔍 ACTIVITY INTERCEPTOR CALLED FOR: {input}")
        self.logger.info(
            f"DEBUG: PersistenceActivityInterceptor.execute_activity called!"
        )
        activity_info = activity.info()
        print(
            f"🔍 ACTIVITY TYPE: {activity_info.activity_type}, ID: {activity_info.activity_id}"
        )
        self.logger.info(
            f"DEBUG: Activity type: {activity_info.activity_type}, ID: {activity_info.activity_id}"
        )

        # Skip persistence system's own activities to prevent infinite loops
        if activity_info.activity_type == "_signal_persistence_workflow":
            print(
                f"⏭️ Skipping persistence tracking for persistence system activity: {activity_info.activity_type}"
            )
            return await super().execute_activity(input)

        print(
            f"✅ TRACKING ACTIVITY: {activity_info.activity_type} (ID: {activity_info.activity_id})"
        )

        # Extract metadata with better error handling
        print(f"🔍 Extracting metadata from args: {input.args}")
        try:
            organization_id = self._extract_organization_id(input.args)
            print(f"🔍 Extracted organization_id: {organization_id}")
        except Exception as e:
            print(f"❌ Failed to extract organization_id: {e}")
            organization_id = None

        try:
            flow_execution_id = self._extract_flow_execution_id(input.args)
            print(f"🔍 Extracted flow_execution_id: {flow_execution_id}")
        except Exception as e:
            print(f"❌ Failed to extract flow_execution_id: {e}")
            flow_execution_id = None

        start_time = datetime.utcnow()

        # Generate a unique step_execution_id for this activity execution
        # Use workflow_id + activity_id + attempt to create a deterministic but unique ID
        activity_key = f"{activity_info.workflow_id}-{activity_info.activity_id}-{activity_info.attempt}"
        step_execution_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, activity_key))

        # Store it for reuse in completion/error events
        self._step_execution_ids[activity_key] = step_execution_id

        print(
            f"🔑 Generated step_execution_id: {step_execution_id} for activity: {activity_info.activity_type}"
        )

        # Log activity start
        self.logger.info(
            f"Starting activity {activity_info.activity_type} "
            f"(id: {activity_info.activity_id}) "
            f"with flow_execution_id: {flow_execution_id}, "
            f"organization_id: {organization_id}, "
            f"step_execution_id: {step_execution_id}"
        )
        self.logger.info(f"DEBUG: Activity args received: {input.args}")

        # Send activity start signal with better error handling
        print(
            f"📤 About to send activity START signal for {activity_info.activity_type}"
        )
        try:
            await self._send_lifecycle_signal(
                event_type="activity_start",
                workflow_id=activity_info.workflow_id,
                run_id=activity_info.workflow_run_id,
                activity_id=activity_info.activity_id,
                activity_type=activity_info.activity_type,
                organization_id=organization_id,
                flow_execution_id=flow_execution_id,
                step_execution_id=step_execution_id,  # Pass the generated ID
                timestamp=start_time,
                data={
                    "task_queue": activity_info.task_queue,
                    "input_args": self._safe_serialize_args(input.args),
                    "attempt": activity_info.attempt,
                    "is_local": activity_info.is_local,
                    "scheduled_timestamp": activity_info.scheduled_time.isoformat()
                    if activity_info.scheduled_time
                    else None,
                    "started_timestamp": activity_info.started_time.isoformat()
                    if activity_info.started_time
                    else None,
                },
            )
            print(
                f"✅ Successfully sent activity START signal for {activity_info.activity_type}"
            )
        except Exception as e:
            print(
                f"❌ FAILED to send activity START signal for {activity_info.activity_type}: {e}"
            )
            self.logger.error(f"Failed to send activity start signal: {e}")
            # Continue execution even if signaling fails

        try:
            # Remove metadata from args before executing the actual activity
            cleaned_input = input
            if input.args and len(input.args) > 0:
                last_arg = input.args[-1]
                if isinstance(last_arg, dict) and last_arg.get(
                    "_is_persistence_metadata"
                ):
                    # Create new input with metadata removed
                    cleaned_args = input.args[
                        :-1
                    ]  # Remove the last argument (metadata)
                    cleaned_input = replace(input, args=cleaned_args)
                    print(
                        f"🧹 Removed metadata from args. Original: {len(input.args)} args, Cleaned: {len(cleaned_args)} args"
                    )

            # Execute the actual activity with cleaned args
            result = await super().execute_activity(cleaned_input)
            end_time = datetime.utcnow()
            duration = (end_time - start_time).total_seconds()

            # Detect entities in the result
            detection_context = {
                "workflow_id": activity_info.workflow_id,
                "run_id": activity_info.workflow_run_id,
                "activity_id": activity_info.activity_id,
                "activity_type": activity_info.activity_type,
                "organization_id": organization_id,
                "detection_timestamp": end_time.isoformat(),
            }

            entity_result = self.entity_detector.detect_entities(
                result, detection_context
            )

            if entity_result.total_count > 0:
                # Send entities signal
                await self._send_entities_signal(
                    entity_result, activity_info, organization_id
                )

            # Retrieve the step_execution_id generated at start
            activity_key = f"{activity_info.workflow_id}-{activity_info.activity_id}-{activity_info.attempt}"
            step_execution_id = self._step_execution_ids.get(activity_key)

            if not step_execution_id:
                print(
                    f"⚠️ No step_execution_id found for activity key: {activity_key}, generating new one"
                )
                step_execution_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, activity_key))

            # Send activity completion signal
            print(
                f"📤 Sending activity COMPLETE signal for {activity_info.activity_type} with step_execution_id: {step_execution_id}"
            )
            await self._send_lifecycle_signal(
                event_type="activity_complete",
                workflow_id=activity_info.workflow_id,
                run_id=activity_info.workflow_run_id,
                activity_id=activity_info.activity_id,
                activity_type=activity_info.activity_type,
                organization_id=organization_id,
                flow_execution_id=flow_execution_id,
                step_execution_id=step_execution_id,  # Use the same ID from start
                timestamp=end_time,
                data={
                    "result": self._safe_serialize_result(result),
                    "duration_seconds": duration,
                    "entities_detected": entity_result.total_count,
                    "entity_counts": entity_result.entity_counts,
                    "relationships_count": len(entity_result.relationships),
                    "attempt": activity_info.attempt,
                },
            )

            return result

        except Exception as error:
            end_time = datetime.utcnow()
            duration = (end_time - start_time).total_seconds()

            # Determine if this is a cancellation
            is_cancellation = "cancel" in str(error).lower()
            event_type = (
                "activity_cancellation" if is_cancellation else "activity_error"
            )

            # Retrieve the step_execution_id generated at start
            activity_key = f"{activity_info.workflow_id}-{activity_info.activity_id}-{activity_info.attempt}"
            step_execution_id = self._step_execution_ids.get(activity_key)

            if not step_execution_id:
                print(
                    f"⚠️ No step_execution_id found for error activity key: {activity_key}, generating new one"
                )
                step_execution_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, activity_key))

            # Send activity error/cancellation signal
            await self._send_lifecycle_signal(
                event_type=event_type,
                workflow_id=activity_info.workflow_id,
                run_id=activity_info.workflow_run_id,
                activity_id=activity_info.activity_id,
                activity_type=activity_info.activity_type,
                organization_id=organization_id,
                flow_execution_id=flow_execution_id,
                step_execution_id=step_execution_id,  # Use the same ID from start
                timestamp=end_time,
                data={
                    "error": str(error),
                    "error_type": type(error).__name__,
                    "duration_seconds": duration,
                    "attempt": activity_info.attempt,
                    "is_temporal_error": isinstance(error, TemporalError),
                    "is_cancellation": is_cancellation,
                },
            )
            raise

    def _extract_organization_id(self, args: tuple) -> Optional[str]:
        """Extract organization ID from activity arguments."""
        if not args:
            return None

        # Check last argument for persistence metadata
        if len(args) > 0:
            last_arg = args[-1]
            if isinstance(last_arg, dict) and last_arg.get("_is_persistence_metadata"):
                return last_arg.get("_organization_id")

        # Fallback: check if organization_id is passed as a regular argument
        # (some activities might have organization_id as a parameter)
        for arg in args:
            if isinstance(arg, str) and len(arg) == 36:  # UUID length
                # This might be an organization_id
                pass
            elif isinstance(arg, dict):
                if "organization_id" in arg:
                    return arg["organization_id"]
                elif "organizationId" in arg:
                    return arg["organizationId"]
                org_id = self.entity_detector.extract_organization_id(arg)
                if org_id:
                    return org_id

        return None

    def _extract_flow_execution_id(self, args: tuple) -> Optional[str]:
        """Extract flow_execution_id from activity arguments."""
        if not args:
            return None

        # Check last argument for persistence metadata
        if len(args) > 0:
            last_arg = args[-1]
            if isinstance(last_arg, dict) and last_arg.get("_is_persistence_metadata"):
                return last_arg.get("_flow_execution_id")

        return None

    def _safe_serialize_args(self, args: tuple) -> List[Any]:
        """Safely serialize activity arguments."""
        if not args:
            return []

        serialized_args = []
        for i, arg in enumerate(args):
            try:
                # Use entity detector's safe serialization
                serialized_arg = self.entity_detector._safe_serialize(arg)
                serialized_args.append(serialized_arg)
            except Exception as e:
                self.logger.warning(f"Failed to serialize argument {i}: {e}")
                serialized_args.append(
                    {
                        "_serialization_error": str(e),
                        "_type": type(arg).__name__,
                        "_index": i,
                    }
                )

        return serialized_args

    def _safe_serialize_result(self, result: Any) -> Any:
        """Safely serialize activity result."""
        return self.entity_detector._safe_serialize(result)

    async def _send_lifecycle_signal(
        self,
        event_type: str,
        workflow_id: str,
        run_id: str,
        activity_id: str,
        activity_type: str,
        organization_id: Optional[str],
        flow_execution_id: Optional[str],
        step_execution_id: Optional[str],  # Add step_execution_id parameter
        timestamp: datetime,
        data: Dict[str, Any],
    ) -> None:
        """Send lifecycle event signal to persistence workflow."""
        print(
            f"📨 _send_lifecycle_signal: {activity_type} - {event_type} (flow_execution_id={flow_execution_id})"
        )
        self.logger.info(
            f"DEBUG: Activity _send_lifecycle_signal called for {activity_type} "
            f"with event_type={event_type}, flow_execution_id={flow_execution_id}"
        )
        try:
            import os

            # Check if we're in a test environment
            is_test_env = (
                "pytest" in os.getenv("_", "")
                or "test" in os.getenv("TEMPORAL_CLUSTER_URL", "").lower()
                or os.getenv("PYTEST_CURRENT_TEST") is not None
                or True  # Force test environment mode for now
            )

            print(f"🔧 DEBUG: Environment check - is_test_env={is_test_env}")

            signal_data = {
                "event_type": event_type,
                "workflow_id": workflow_id,
                "run_id": run_id,
                "activity_id": activity_id,
                "activity_type": activity_type,
                "organization_id": organization_id,
                "flow_execution_id": flow_execution_id,  # Add flow_execution_id here
                "step_execution_id": step_execution_id,  # Add step_execution_id here
                "status": _derive_status_from_event_type(event_type),
                "timestamp": timestamp.isoformat(),
                "data": data,
            }

            # Use shared worker client for test environments
            global _worker_client
            print(
                f"🔧 DEBUG: _worker_client status: {'exists' if _worker_client else 'None'}"
            )
            self.logger.info(
                f"DEBUG: is_test_env={is_test_env}, _worker_client={'exists' if _worker_client else 'None'}"
            )

            if is_test_env and _worker_client:
                # In test environments, use the shared worker client
                print(f"🔧 DEBUG: Using worker client for signaling")
                try:
                    persistence_workflow_id = self.persistence_workflow_id
                    print(
                        f"🔧 DEBUG: Getting handle for persistence workflow: {persistence_workflow_id}"
                    )
                    handle = _worker_client.get_workflow_handle(persistence_workflow_id)
                    print(
                        f"🔧 DEBUG: Sending signal 'track_lifecycle' with args: {[signal_data['event_type'], signal_data['workflow_id'], signal_data.get('activity_id'), signal_data.get('status', 'active')]}"
                    )
                    await handle.signal(
                        "track_lifecycle",
                        args=[
                            signal_data["event_type"],
                            signal_data["workflow_id"],
                            signal_data.get(
                                "activity_id"
                            ),  # step_id (activity_id for activities)
                            signal_data.get("status", "active"),  # status
                            signal_data,  # metadata - pass the entire signal_data as metadata
                        ],
                    )
                    print(
                        f"✅ Successfully sent lifecycle signal via worker client to {persistence_workflow_id}"
                    )
                    self.logger.debug(
                        f"Successfully sent lifecycle signal via worker client to {persistence_workflow_id}"
                    )
                except Exception as signal_error:
                    print(f"❌ Failed to signal via worker client: {signal_error}")
                    self.logger.error(
                        f"Could not signal via worker client: {signal_error}"
                    )
                    raise  # Re-raise to see the actual error
            elif not is_test_env:
                # Production: create client connection
                print(f"🔧 DEBUG: Using production client connection")
                from temporalio.client import Client

                TEMPORAL_CLUSTER_URL = os.getenv(
                    "TEMPORAL_CLUSTER_URL", "localhost:7233"
                )
                client = await Client.connect(TEMPORAL_CLUSTER_URL)

                persistence_workflow_id = self.persistence_workflow_id

                try:
                    handle = client.get_workflow_handle(persistence_workflow_id)
                    await handle.signal(
                        "track_lifecycle",
                        args=[
                            signal_data["event_type"],
                            signal_data["workflow_id"],
                            signal_data.get(
                                "activity_id"
                            ),  # step_id (activity_id for activities)
                            signal_data.get("status", "active"),  # status
                            signal_data,  # metadata - pass the entire signal_data as metadata
                        ],
                    )
                    print(
                        f"✅ Successfully sent lifecycle signal to {persistence_workflow_id}"
                    )
                    self.logger.debug(
                        f"Successfully sent lifecycle signal to {persistence_workflow_id}"
                    )
                except Exception as signal_error:
                    print(f"❌ Could not signal persistence workflow: {signal_error}")
                    self.logger.error(
                        f"Could not signal persistence workflow: {signal_error}"
                    )
                    raise  # Re-raise to see the actual error
                finally:
                    try:
                        await client.close()
                    except:
                        pass
            else:
                # Test environment without worker client
                print(f"⚠️ TEST MODE: No worker client available for signaling")
                self.logger.warning(
                    f"TEST MODE: No worker client available for signaling"
                )

        except Exception as e:
            # Log the full error details but don't fail the main activity
            print(
                f"❌ CRITICAL: Failed to send lifecycle signal: {type(e).__name__}: {e}"
            )
            self.logger.error(
                f"Failed to send lifecycle signal: {type(e).__name__}: {e}"
            )
            import traceback

            self.logger.error(f"Full traceback: {traceback.format_exc()}")
            # Note: Not re-raising to avoid breaking the main activity execution

    async def _send_entities_signal(
        self,
        entity_result: EntityDetectionResult,
        activity_info: Any,
        organization_id: Optional[str],
    ) -> None:
        """Send detected entities signal to persistence workflow."""
        try:
            import os

            # Check if we're in a test environment
            is_test_env = (
                "pytest" in os.getenv("_", "")
                or "test" in os.getenv("TEMPORAL_CLUSTER_URL", "").lower()
                or os.getenv("PYTEST_CURRENT_TEST") is not None
            )

            signal_data = {
                "entities": entity_result.entities,
                "total_count": entity_result.total_count,
                "entity_counts": entity_result.entity_counts,
                "relationships": entity_result.relationships,
                "context": {
                    **entity_result.context,
                    "workflow_id": activity_info.workflow_id,
                    "run_id": activity_info.workflow_run_id,
                    "activity_id": activity_info.activity_id,
                    "activity_type": activity_info.activity_type,
                    "organization_id": organization_id,
                    "task_queue": activity_info.task_queue,
                },
            }

            # Use shared worker client for test environments
            global _worker_client
            if is_test_env and _worker_client:
                # In test environments, use the shared worker client
                try:
                    persistence_workflow_id = self.persistence_workflow_id
                    handle = _worker_client.get_workflow_handle(persistence_workflow_id)
                    await handle.signal(
                        "persist_entities",
                        "persist_items",  # operation type
                        signal_data["entities"],  # entities
                        signal_data.get("context"),  # metadata
                    )
                    self.logger.debug(
                        f"Successfully sent entities signal via worker client to {persistence_workflow_id}"
                    )
                except Exception as signal_error:
                    self.logger.debug(
                        f"Could not signal via worker client: {signal_error}"
                    )
            elif not is_test_env:
                # Production: create client connection
                from temporalio.client import Client

                TEMPORAL_CLUSTER_URL = os.getenv(
                    "TEMPORAL_CLUSTER_URL", "localhost:7233"
                )
                client = await Client.connect(TEMPORAL_CLUSTER_URL)

                persistence_workflow_id = self.persistence_workflow_id

                try:
                    handle = client.get_workflow_handle(persistence_workflow_id)
                    await handle.signal(
                        "persist_entities",
                        "persist_items",  # operation type
                        signal_data["entities"],  # entities
                        signal_data.get("context"),  # metadata
                    )
                    self.logger.debug(
                        f"Successfully sent entities signal to {persistence_workflow_id}"
                    )
                except Exception as signal_error:
                    self.logger.debug(
                        f"Could not signal persistence workflow: {signal_error}"
                    )
                finally:
                    try:
                        await client.close()
                    except:
                        pass
            else:
                # Test environment without worker client
                self.logger.debug(
                    f"TEST MODE: No worker client available for signaling"
                )

        except Exception as e:
            # Never fail the main activity due to persistence issues
            self.logger.warning(f"Failed to send entities signal: {e}")


# Global variable to store the client for activities in test environments
# This will be set by the worker when it starts in test mode
_worker_client = None


def _set_worker_client(client):
    """Set the worker client for activities to use in test environments."""
    global _worker_client
    _worker_client = client


def _derive_status_from_event_type(event_type: str) -> str:
    """Derive status from event type for activity lifecycle events."""
    if event_type.endswith("_start"):
        return "started"
    elif event_type.endswith("_complete"):
        return "completed"
    elif event_type.endswith("_error"):
        return "failed"
    elif event_type.endswith("_cancellation"):
        return "cancelled"
    else:
        return "active"


class PersistenceWorkflowOutboundInterceptor(WorkflowOutboundInterceptor):
    """
    Workflow outbound interceptor for injecting flow_execution_id and organization_id into activity calls.

    This interceptor is responsible for propagating context from workflows to activities
    by injecting the flow_execution_id and organization_id into activity arguments.
    """

    def __init__(
        self,
        next_interceptor: WorkflowOutboundInterceptor,
        inbound_interceptor: "PersistenceWorkflowInterceptor",
    ):
        super().__init__(next_interceptor)
        self.logger = workflow.logger
        self.inbound_interceptor = inbound_interceptor

    async def start_activity(self, input: StartActivityInput) -> Any:
        """
        Intercept activity start to inject flow_execution_id and organization_id into inputs.
        """
        # Skip metadata injection for persistence system's own activities
        if input.activity == "_signal_persistence_workflow":
            print(
                f"⏭️ OUTBOUND: Skipping metadata injection for persistence system activity: {input.activity}"
            )
            return await super().start_activity(input)

        print(f"🚀 OUTBOUND INTERCEPTOR CALLED for activity: {input.activity}")
        print(
            f"🚀 flow_execution_id={self.inbound_interceptor.flow_execution_id}, organization_id={self.inbound_interceptor.organization_id}"
        )
        self.logger.info(
            f"DEBUG: Outbound interceptor injecting flow_execution_id={self.inbound_interceptor.flow_execution_id}, "
            f"organization_id={self.inbound_interceptor.organization_id} into activity {input.activity}"
        )
        try:
            # Inject metadata for non-persistence activities
            if not hasattr(self.inbound_interceptor, "flow_execution_id"):
                raise RuntimeError(
                    f"Outbound interceptor error: inbound_interceptor has no flow_execution_id attribute. "
                    f"Attributes: {dir(self.inbound_interceptor)}"
                )

            if not self.inbound_interceptor.flow_execution_id:
                raise RuntimeError(
                    f"Outbound interceptor error: flow_execution_id is None or empty! "
                    f"This should not happen - check workflow interceptor initialization."
                )

            # Get the original args and inject the IDs
            original_args = input.args or []

            # Create enhanced args with injected IDs
            enhanced_args = list(original_args)

            # ALWAYS append metadata as the LAST argument to not break activity signatures
            # Activities can check for this extra argument if they need it
            metadata = {
                "_flow_execution_id": self.inbound_interceptor.flow_execution_id,
                "_organization_id": self.inbound_interceptor.organization_id,
                "_organization_id": self.inbound_interceptor.organization_id,
                "_is_persistence_metadata": True,  # Flag to identify this argument
            }
            enhanced_args.append(metadata)
            print(f"🚀 Injecting metadata: {metadata}")

            # Create new input with enhanced args using dataclasses.replace
            enhanced_input = replace(input, args=enhanced_args)
            result = await super().start_activity(enhanced_input)

            return result

        except Exception as error:
            self.logger.warning(f"Activity {input.activity} failed: {error}")
            raise


@activity.defn
async def _signal_persistence_workflow(params: Dict[str, Any]) -> str:
    """
    Activity to send signals to persistence workflow.
    This is used in test environments where workflows can't access external clients.
    """
    signal_type = params["signal_type"]
    persistence_workflow_id = params["persistence_workflow_id"]
    signal_data = params["signal_data"]
    workflow_class = params.get("workflow_class", "PersistenceCollectorWorkflow")
    task_queue = params.get("task_queue", "persistence-queue")

    # Log what type of event this is
    event_type = signal_data.get("event_type", "unknown")
    activity_id = signal_data.get("activity_id")

    if activity_id:
        logger = logging.getLogger(__name__)
        logger.info(f"ACTIVITY SIGNAL: {event_type} for activity {activity_id}")
    else:
        logger = logging.getLogger(__name__)
        logger.info(f"WORKFLOW SIGNAL: {event_type}")

    # Check for test environment first
    import os

    is_test_env = (
        "pytest" in os.getenv("_", "")
        or "test" in os.getenv("TEMPORAL_CLUSTER_URL", "").lower()
        or os.getenv("PYTEST_CURRENT_TEST") is not None
    )

    # In test environments with local server, connect to the actual Temporal server
    if is_test_env:
        from temporalio.client import Client

        # In test environments, we use the local Temporal server that's running
        # Get the host from environment or use default test server port
        test_host = os.getenv(
            "TEMPORAL_TEST_HOST", "localhost:55631"
        )  # Default test server port

        # Check if we have the worker client first for time-skipping environments
        global _worker_client
        if _worker_client:
            # Try using the worker client first (for time-skipping environments)
            try:
                handle = _worker_client.get_workflow_handle(persistence_workflow_id)
                # Extract the arguments from signal_data for track_lifecycle
                if signal_type == "track_lifecycle":
                    await handle.signal(
                        signal_type,
                        signal_data["event_type"],
                        signal_data["workflow_id"],
                        signal_data.get("step_id"),
                        signal_data.get("status", "active"),
                        signal_data,  # metadata
                    )
                elif signal_type == "persist_entities":
                    await handle.signal(
                        signal_type,
                        "persist_items",
                        signal_data["entities"],
                        signal_data.get("context"),
                    )
                else:
                    await handle.signal(signal_type, signal_data)
                return f"SUCCESS: Signaled {persistence_workflow_id} with {signal_type} using worker client"
            except Exception as e:
                # If worker client fails, fall back to connecting to the server
                logger = logging.getLogger(__name__)
                logger.info(
                    f"Worker client failed ({e}), trying direct server connection to {test_host}"
                )

        # Connect to the test server directly
        try:
            client = await Client.connect(test_host)
            handle = client.get_workflow_handle(persistence_workflow_id)
            # Extract the arguments from signal_data and pass using args parameter
            if signal_type == "track_lifecycle":
                # Pass arguments using the args parameter
                await handle.signal(
                    signal_type,
                    args=[
                        signal_data["event_type"],
                        signal_data["workflow_id"],
                        signal_data.get("step_id"),
                        signal_data.get("status", "active"),
                        signal_data,  # metadata
                    ],
                )
            elif signal_type == "persist_entities":
                # Pass arguments using the args parameter
                await handle.signal(
                    signal_type,
                    args=[
                        "persist_items",
                        signal_data["entities"],
                        signal_data.get("context"),
                    ],
                )
            else:
                await handle.signal(signal_type, signal_data)
            await client.close()
            return f"SUCCESS: Signaled {persistence_workflow_id} with {signal_type} via test server"
        except Exception as e:
            logger = logging.getLogger(__name__)
            logger.error(
                f"CRITICAL: Failed to signal {persistence_workflow_id} in test environment: {e}"
            )
            # Re-raise to fail the activity properly
            raise RuntimeError(
                f"Failed to signal {persistence_workflow_id}: {e}"
            ) from e
    else:
        # Production environment - create client connection
        from temporalio.client import Client

        TEMPORAL_CLUSTER_URL = os.getenv("TEMPORAL_CLUSTER_URL", "localhost:7233")
        client = await Client.connect(TEMPORAL_CLUSTER_URL)

        try:
            # For production, we also can't easily use signal_with_start without the actual workflow class.
            # Just try to get the handle and signal. If the workflow doesn't exist, it will fail.
            handle = client.get_workflow_handle(persistence_workflow_id)
            # Extract the arguments from signal_data and pass using args parameter
            if signal_type == "track_lifecycle":
                # Pass arguments using the args parameter
                await handle.signal(
                    signal_type,
                    args=[
                        signal_data["event_type"],
                        signal_data["workflow_id"],
                        signal_data.get("step_id"),
                        signal_data.get("status", "active"),
                        signal_data,  # metadata
                    ],
                )
            elif signal_type == "persist_entities":
                # Pass arguments using the args parameter
                await handle.signal(
                    signal_type,
                    args=[
                        "persist_items",
                        signal_data["entities"],
                        signal_data.get("context"),
                    ],
                )
            else:
                await handle.signal(signal_type, signal_data)
            return f"SUCCESS: Signaled {persistence_workflow_id} with {signal_type} in production"
        finally:
            try:
                await client.close()
            except:
                pass
