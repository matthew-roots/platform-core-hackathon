# Python Base Interceptor for Entity Detection

## Objective
Implement a base interceptor that automatically detects and captures entities (`items`, `documents`, `fields`) and lifecycle events from all workflow and activity executions for persistence.

## Context
This interceptor extends the logging interceptor pattern to automatically detect entity data in workflow/activity outputs and signal the persistence workflow. It also tracks all lifecycle events for flow_execution and step_execution records.

## Implementation Requirements

### 1. Create Enhanced Base Interceptor
Create `agent/core/interceptors/persistence_interceptor.py`:

```python
from typing import Any, Optional, Dict, List, Set
from temporalio import workflow, activity
from temporalio.worker import WorkflowInboundInterceptor, ActivityInboundInterceptor
from temporalio.client import Client
import logging
import json
import time
from datetime import datetime
from dataclasses import dataclass, field
import asyncio
from uuid import uuid4

logger = logging.getLogger(__name__)

@dataclass
class EntityDetectionResult:
    """Result of entity detection in output data"""
    items: List[Dict[str, Any]] = field(default_factory=list)
    documents: List[Dict[str, Any]] = field(default_factory=list)
    fields: List[Dict[str, Any]] = field(default_factory=list)
    relationships: List[Dict[str, Any]] = field(default_factory=list)
    
    def has_entities(self) -> bool:
        """Check if any entities were detected"""
        return bool(self.items or self.documents or self.fields)

class PersistenceWorkflowInterceptor(WorkflowInboundInterceptor):
    """Intercepts workflow execution for entity detection and lifecycle tracking"""
    
    def __init__(
        self,
        next: Optional[WorkflowInboundInterceptor] = None,
        temporal_client: Optional[Client] = None,
        persistence_workflow_id: str = "persistence-workflow",
        enable_entity_detection: bool = True,
        enable_lifecycle_tracking: bool = True,
    ):
        super().__init__(next)
        self.temporal_client = temporal_client
        self.persistence_workflow_id = persistence_workflow_id
        self.enable_entity_detection = enable_entity_detection
        self.enable_lifecycle_tracking = enable_lifecycle_tracking
        self.execution_id = str(uuid4())
        self.start_time = None
        self.workflow_info = None
        
    async def execute_workflow(self, input: Any) -> Any:
        """Track workflow lifecycle and detect entities in output"""
        
        self.workflow_info = workflow.info()
        self.start_time = time.time()
        
        # Track workflow start
        if self.enable_lifecycle_tracking:
            await self._track_workflow_start(input)
        
        try:
            # Execute the actual workflow
            result = await super().execute_workflow(input)
            
            # Detect entities in the result
            if self.enable_entity_detection and result:
                await self._detect_and_persist_entities(result, "workflow_output")
            
            # Track workflow completion
            if self.enable_lifecycle_tracking:
                await self._track_workflow_completion(result)
            
            return result
            
        except Exception as e:
            # Track workflow failure
            if self.enable_lifecycle_tracking:
                await self._track_workflow_failure(e)
            raise
    
    async def _track_workflow_start(self, input: Any) -> None:
        """Send signal to track workflow start"""
        try:
            lifecycle_data = {
                "event_type": "workflow_start",
                "flow_execution_id": self.execution_id,
                "workflow_id": self.workflow_info.workflow_id,
                "run_id": self.workflow_info.run_id,
                "workflow_type": self.workflow_info.workflow_type,
                "task_queue": self.workflow_info.task_queue,
                "attempt": self.workflow_info.attempt,
                "parent_workflow_id": self.workflow_info.parent.workflow_id if self.workflow_info.parent else None,
                "parent_run_id": self.workflow_info.parent.run_id if self.workflow_info.parent else None,
                "started_at": datetime.utcnow().isoformat(),
                "input": self._safe_serialize(input, max_size=5000),
                "status": "RUNNING",
            }
            
            await self._send_persistence_signal("track_lifecycle", lifecycle_data)
            
        except Exception as e:
            logger.error(f"Failed to track workflow start: {e}")
    
    async def _track_workflow_completion(self, result: Any) -> None:
        """Send signal to track workflow completion"""
        try:
            lifecycle_data = {
                "event_type": "workflow_complete",
                "flow_execution_id": self.execution_id,
                "workflow_id": self.workflow_info.workflow_id,
                "run_id": self.workflow_info.run_id,
                "completed_at": datetime.utcnow().isoformat(),
                "duration_ms": int((time.time() - self.start_time) * 1000),
                "output": self._safe_serialize(result, max_size=5000),
                "status": "COMPLETED",
            }
            
            await self._send_persistence_signal("track_lifecycle", lifecycle_data)
            
        except Exception as e:
            logger.error(f"Failed to track workflow completion: {e}")
    
    async def _track_workflow_failure(self, error: Exception) -> None:
        """Send signal to track workflow failure"""
        try:
            lifecycle_data = {
                "event_type": "workflow_failure",
                "flow_execution_id": self.execution_id,
                "workflow_id": self.workflow_info.workflow_id,
                "run_id": self.workflow_info.run_id,
                "failed_at": datetime.utcnow().isoformat(),
                "duration_ms": int((time.time() - self.start_time) * 1000),
                "error": str(error),
                "error_type": type(error).__name__,
                "status": "FAILED",
                "stack_trace": self._get_stack_trace(error),
            }
            
            await self._send_persistence_signal("track_lifecycle", lifecycle_data)
            
        except Exception as e:
            logger.error(f"Failed to track workflow failure: {e}")
    
    async def _detect_and_persist_entities(self, data: Any, source: str) -> None:
        """Detect entities in data and send persistence signal"""
        try:
            detection_result = self._detect_entities(data)
            
            if not detection_result.has_entities():
                return
            
            # Prepare persistence data
            persistence_data = {
                "source": source,
                "source_id": self.workflow_info.workflow_id,
                "run_id": self.workflow_info.run_id,
                "execution_id": self.execution_id,
                "detected_at": datetime.utcnow().isoformat(),
                "items": detection_result.items,
                "documents": detection_result.documents,
                "fields": detection_result.fields,
                "relationships": detection_result.relationships,
            }
            
            await self._send_persistence_signal("persist_entities", persistence_data)
            
        except Exception as e:
            logger.error(f"Failed to detect/persist entities: {e}")
    
    def _detect_entities(self, data: Any, parent_type: str = None, parent_id: str = None) -> EntityDetectionResult:
        """
        Recursively detect entities in data structure.
        Handles nested relationships between items, documents, and fields.
        """
        result = EntityDetectionResult()
        
        if not isinstance(data, dict):
            return result
        
        # Detect top-level entities
        if "items" in data and isinstance(data["items"], list):
            for item in data["items"]:
                if isinstance(item, dict):
                    item_id = item.get("id", str(uuid4()))
                    item["_detected_id"] = item_id
                    result.items.append(item)
                    
                    # Check for nested documents
                    if "documents" in item and isinstance(item["documents"], list):
                        for doc in item["documents"]:
                            if isinstance(doc, dict):
                                doc_id = doc.get("id", str(uuid4()))
                                doc["_detected_id"] = doc_id
                                doc["_parent_item_id"] = item_id
                                result.documents.append(doc)
                                result.relationships.append({
                                    "parent_type": "item",
                                    "parent_id": item_id,
                                    "child_type": "document",
                                    "child_id": doc_id,
                                })
                                
                                # Check for nested fields in document
                                nested_fields = self._extract_fields(doc, "document", doc_id)
                                result.fields.extend(nested_fields["fields"])
                                result.relationships.extend(nested_fields["relationships"])
                    
                    # Check for nested fields in item
                    nested_fields = self._extract_fields(item, "item", item_id)
                    result.fields.extend(nested_fields["fields"])
                    result.relationships.extend(nested_fields["relationships"])
        
        # Detect top-level documents
        if "documents" in data and isinstance(data["documents"], list):
            for doc in data["documents"]:
                if isinstance(doc, dict):
                    doc_id = doc.get("id", str(uuid4()))
                    doc["_detected_id"] = doc_id
                    if parent_id and parent_type == "item":
                        doc["_parent_item_id"] = parent_id
                    result.documents.append(doc)
                    
                    # Check for nested fields
                    nested_fields = self._extract_fields(doc, "document", doc_id)
                    result.fields.extend(nested_fields["fields"])
                    result.relationships.extend(nested_fields["relationships"])
        
        # Detect top-level fields
        if "fields" in data and isinstance(data["fields"], list):
            for field_data in data["fields"]:
                if isinstance(field_data, dict):
                    field_id = field_data.get("id", str(uuid4()))
                    field_data["_detected_id"] = field_id
                    if parent_id:
                        field_data[f"_parent_{parent_type}_id"] = parent_id
                    result.fields.append(field_data)
                    
                    if parent_id and parent_type:
                        result.relationships.append({
                            "parent_type": parent_type,
                            "parent_id": parent_id,
                            "child_type": "field",
                            "child_id": field_id,
                        })
        
        return result
    
    def _extract_fields(self, data: Dict[str, Any], parent_type: str, parent_id: str) -> Dict[str, List]:
        """Extract fields from an entity and create relationships"""
        fields = []
        relationships = []
        
        if "fields" in data and isinstance(data["fields"], list):
            for field_data in data["fields"]:
                if isinstance(field_data, dict):
                    field_id = field_data.get("id", str(uuid4()))
                    field_data["_detected_id"] = field_id
                    field_data[f"_parent_{parent_type}_id"] = parent_id
                    fields.append(field_data)
                    relationships.append({
                        "parent_type": parent_type,
                        "parent_id": parent_id,
                        "child_type": "field",
                        "child_id": field_id,
                    })
        
        return {"fields": fields, "relationships": relationships}
    
    async def _send_persistence_signal(self, signal_name: str, data: Dict[str, Any]) -> None:
        """Send signal to persistence workflow"""
        if not self.temporal_client:
            return
        
        try:
            handle = self.temporal_client.get_workflow_handle(self.persistence_workflow_id)
            await handle.signal(signal_name, data)
        except Exception as e:
            logger.error(f"Failed to send persistence signal '{signal_name}': {e}")
    
    def _safe_serialize(self, obj: Any, max_size: int = 10000) -> Any:
        """Safely serialize objects for storage"""
        try:
            serialized = json.dumps(obj, default=str)
            if len(serialized) > max_size:
                return {"_truncated": True, "preview": serialized[:max_size]}
            return json.loads(serialized)
        except Exception:
            return str(obj)[:max_size]
    
    def _get_stack_trace(self, error: Exception) -> str:
        """Get stack trace for error logging"""
        import traceback
        return "".join(traceback.format_exception(type(error), error, error.__traceback__))


class PersistenceActivityInterceptor(ActivityInboundInterceptor):
    """Intercepts activity execution for entity detection and lifecycle tracking"""
    
    def __init__(
        self,
        next: Optional[ActivityInboundInterceptor] = None,
        temporal_client: Optional[Client] = None,
        persistence_workflow_id: str = "persistence-workflow",
        enable_entity_detection: bool = True,
        enable_lifecycle_tracking: bool = True,
    ):
        super().__init__(next)
        self.temporal_client = temporal_client
        self.persistence_workflow_id = persistence_workflow_id
        self.enable_entity_detection = enable_entity_detection
        self.enable_lifecycle_tracking = enable_lifecycle_tracking
        self.step_execution_id = str(uuid4())
        
    async def execute_activity(self, input: Any) -> Any:
        """Track activity lifecycle and detect entities in output"""
        
        info = activity.info()
        start_time = time.time()
        
        # Track activity start
        if self.enable_lifecycle_tracking:
            await self._track_activity_start(info, input)
        
        try:
            # Execute the actual activity
            result = await super().execute_activity(input)
            
            # Detect entities in the result
            if self.enable_entity_detection and result:
                await self._detect_and_persist_entities(info, result)
            
            # Track activity completion
            if self.enable_lifecycle_tracking:
                await self._track_activity_completion(info, result, start_time)
            
            return result
            
        except activity.CancelledError as e:
            # Track activity cancellation
            if self.enable_lifecycle_tracking:
                await self._track_activity_cancellation(info, e, start_time)
            raise
            
        except Exception as e:
            # Track activity failure
            if self.enable_lifecycle_tracking:
                await self._track_activity_failure(info, e, start_time)
            raise
    
    async def _track_activity_start(self, info: activity.Info, input: Any) -> None:
        """Track activity/step start"""
        try:
            lifecycle_data = {
                "event_type": "step_start",
                "step_execution_id": self.step_execution_id,
                "activity_id": info.activity_id,
                "activity_type": info.activity_type,
                "workflow_id": info.workflow_id,
                "workflow_run_id": info.workflow_run_id,
                "task_queue": info.task_queue,
                "attempt": info.attempt,
                "started_at": datetime.utcnow().isoformat(),
                "input": self._safe_serialize(input, max_size=5000),
                "status": "RUNNING",
            }
            
            await self._send_persistence_signal("track_lifecycle", lifecycle_data)
            
        except Exception as e:
            logger.error(f"Failed to track activity start: {e}")
    
    async def _track_activity_completion(self, info: activity.Info, result: Any, start_time: float) -> None:
        """Track activity/step completion"""
        try:
            lifecycle_data = {
                "event_type": "step_complete",
                "step_execution_id": self.step_execution_id,
                "activity_id": info.activity_id,
                "completed_at": datetime.utcnow().isoformat(),
                "duration_ms": int((time.time() - start_time) * 1000),
                "output": self._safe_serialize(result, max_size=5000),
                "status": "COMPLETED",
            }
            
            await self._send_persistence_signal("track_lifecycle", lifecycle_data)
            
        except Exception as e:
            logger.error(f"Failed to track activity completion: {e}")
    
    async def _track_activity_failure(self, info: activity.Info, error: Exception, start_time: float) -> None:
        """Track activity/step failure"""
        try:
            lifecycle_data = {
                "event_type": "step_failure",
                "step_execution_id": self.step_execution_id,
                "activity_id": info.activity_id,
                "failed_at": datetime.utcnow().isoformat(),
                "duration_ms": int((time.time() - start_time) * 1000),
                "error": str(error),
                "error_type": type(error).__name__,
                "status": "FAILED",
                "retry_attempt": info.attempt,
            }
            
            await self._send_persistence_signal("track_lifecycle", lifecycle_data)
            
        except Exception as e:
            logger.error(f"Failed to track activity failure: {e}")
    
    async def _track_activity_cancellation(self, info: activity.Info, error: Exception, start_time: float) -> None:
        """Track activity/step cancellation"""
        try:
            lifecycle_data = {
                "event_type": "step_cancelled",
                "step_execution_id": self.step_execution_id,
                "activity_id": info.activity_id,
                "cancelled_at": datetime.utcnow().isoformat(),
                "duration_ms": int((time.time() - start_time) * 1000),
                "reason": str(error),
                "status": "CANCELLED",
            }
            
            await self._send_persistence_signal("track_lifecycle", lifecycle_data)
            
        except Exception as e:
            logger.error(f"Failed to track activity cancellation: {e}")
    
    async def _detect_and_persist_entities(self, info: activity.Info, data: Any) -> None:
        """Detect entities in activity output"""
        # Reuse workflow interceptor's detection logic
        interceptor = PersistenceWorkflowInterceptor(
            temporal_client=self.temporal_client,
            persistence_workflow_id=self.persistence_workflow_id
        )
        
        try:
            detection_result = interceptor._detect_entities(data)
            
            if not detection_result.has_entities():
                return
            
            persistence_data = {
                "source": "activity_output",
                "source_id": info.activity_id,
                "activity_type": info.activity_type,
                "workflow_id": info.workflow_id,
                "step_execution_id": self.step_execution_id,
                "detected_at": datetime.utcnow().isoformat(),
                "items": detection_result.items,
                "documents": detection_result.documents,
                "fields": detection_result.fields,
                "relationships": detection_result.relationships,
            }
            
            await self._send_persistence_signal("persist_entities", persistence_data)
            
        except Exception as e:
            logger.error(f"Failed to detect/persist entities from activity: {e}")
    
    async def _send_persistence_signal(self, signal_name: str, data: Dict[str, Any]) -> None:
        """Send signal to persistence workflow"""
        if not self.temporal_client:
            return
        
        try:
            handle = self.temporal_client.get_workflow_handle(self.persistence_workflow_id)
            await handle.signal(signal_name, data)
        except Exception as e:
            logger.error(f"Failed to send persistence signal '{signal_name}': {e}")
    
    def _safe_serialize(self, obj: Any, max_size: int = 10000) -> Any:
        """Safely serialize objects for storage"""
        try:
            serialized = json.dumps(obj, default=str)
            if len(serialized) > max_size:
                return {"_truncated": True, "preview": serialized[:max_size]}
            return json.loads(serialized)
        except Exception:
            return str(obj)[:max_size]
```

### 2. Create Main Persistence Interceptor
Create `agent/core/interceptors/persistence.py`:

```python
from typing import Optional, Type
from temporalio.worker import (
    Interceptor,
    WorkflowInboundInterceptor,
    ActivityInboundInterceptor,
)
from temporalio.client import Client
from .persistence_interceptor import (
    PersistenceWorkflowInterceptor,
    PersistenceActivityInterceptor,
)

class PersistenceInterceptor(Interceptor):
    """Main interceptor that creates workflow and activity persistence interceptors"""
    
    def __init__(
        self,
        temporal_client: Optional[Client] = None,
        persistence_workflow_id: str = "persistence-workflow",
        enable_entity_detection: bool = True,
        enable_lifecycle_tracking: bool = True,
    ):
        self.temporal_client = temporal_client
        self.persistence_workflow_id = persistence_workflow_id
        self.enable_entity_detection = enable_entity_detection
        self.enable_lifecycle_tracking = enable_lifecycle_tracking
    
    def workflow_interceptor_class(
        self,
        input: WorkflowInboundInterceptor
    ) -> Optional[Type[WorkflowInboundInterceptor]]:
        """Return workflow interceptor class with configuration"""
        class ConfiguredWorkflowInterceptor(PersistenceWorkflowInterceptor):
            def __init__(interceptor_self, next=None):
                super().__init__(
                    next=next,
                    temporal_client=self.temporal_client,
                    persistence_workflow_id=self.persistence_workflow_id,
                    enable_entity_detection=self.enable_entity_detection,
                    enable_lifecycle_tracking=self.enable_lifecycle_tracking,
                )
        
        return ConfiguredWorkflowInterceptor
    
    def activity_interceptor_class(
        self,
        input: ActivityInboundInterceptor
    ) -> Optional[Type[ActivityInboundInterceptor]]:
        """Return activity interceptor class with configuration"""
        class ConfiguredActivityInterceptor(PersistenceActivityInterceptor):
            def __init__(interceptor_self, next=None):
                super().__init__(
                    next=next,
                    temporal_client=self.temporal_client,
                    persistence_workflow_id=self.persistence_workflow_id,
                    enable_entity_detection=self.enable_entity_detection,
                    enable_lifecycle_tracking=self.enable_lifecycle_tracking,
                )
        
        return ConfiguredActivityInterceptor
```

## Acceptance Criteria

1. **Entity Detection**
   - [ ] Detects `items` at top level and nested in outputs
   - [ ] Detects `documents` at all valid nesting levels
   - [ ] Detects `fields` at all valid nesting levels
   - [ ] Maintains parent-child relationships correctly
   - [ ] Generates unique IDs for entities without IDs

2. **Lifecycle Tracking**
   - [ ] Tracks workflow start, completion, and failure
   - [ ] Tracks activity/step start, completion, failure, and cancellation
   - [ ] Records timing information (start, end, duration)
   - [ ] Captures input/output data (with size limits)
   - [ ] Records retry attempts

3. **Signal Sending**
   - [ ] Sends persistence signals asynchronously
   - [ ] Handles signal failures gracefully
   - [ ] Batches entities for efficient persistence
   - [ ] Includes all required metadata

4. **Performance**
   - [ ] Minimal overhead on workflow/activity execution
   - [ ] Non-blocking signal operations
   - [ ] Efficient entity detection algorithm
   - [ ] Configurable enable/disable for features

## Testing Requirements

1. **Unit Tests**
   ```python
   async def test_entity_detection():
       """Test entity detection in various data structures"""
       interceptor = PersistenceWorkflowInterceptor()
       
       # Test nested structure
       data = {
           "items": [{
               "id": "item1",
               "documents": [{
                   "id": "doc1",
                   "fields": [{"id": "field1", "value": "test"}]
               }],
               "fields": [{"id": "field2", "value": "test2"}]
           }],
           "fields": [{"id": "field3", "value": "test3"}]
       }
       
       result = interceptor._detect_entities(data)
       assert len(result.items) == 1
       assert len(result.documents) == 1
       assert len(result.fields) == 3
       assert len(result.relationships) == 3
   
   async def test_lifecycle_tracking():
       """Test lifecycle event tracking"""
       # Mock temporal client
       # Verify signals sent for start/complete/failure
   ```

2. **Integration Tests**
   - Execute workflow with interceptor
   - Verify entities persisted to database
   - Verify lifecycle events recorded
   - Test with various data structures

3. **Performance Tests**
   - Measure interceptor overhead
   - Test with large entity sets
   - Verify no blocking on main execution

## Dependencies
- temporalio SDK
- Python uuid module
- asyncio for async operations
- logging for error handling

## Notes
- Entity detection is recursive but handles cycles
- Lifecycle tracking is fire-and-forget to avoid blocking
- All errors are logged but don't fail the main execution
- Can be combined with logging interceptor