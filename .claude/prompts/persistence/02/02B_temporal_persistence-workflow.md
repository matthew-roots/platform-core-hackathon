# Temporal Persistence Workflow

## Objective
Implement a long-running Temporal workflow that receives signals for entity persistence and lifecycle tracking, managing database operations through TypeScript activities.

## Context
This workflow serves as the central persistence hub, receiving signals from interceptors and coordinating database operations. It uses the continue-as-new pattern for long-running operation and batches operations for efficiency.

## Implementation Requirements

### 1. Create Workflow State Models
Create `agent/domains/persistence/models/persistence_state.py`:

```python
from dataclasses import dataclass, field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum

class PersistenceOperation(Enum):
    """Types of persistence operations"""
    CREATE_ITEM = "create_item"
    CREATE_DOCUMENT = "create_document"
    CREATE_FIELD = "create_field"
    CREATE_RELATIONSHIP = "create_relationship"
    UPDATE_LIFECYCLE = "update_lifecycle"
    CREATE_ARTIFACT = "create_artifact"
    CREATE_CHECKPOINT = "create_checkpoint"

@dataclass
class PersistenceState:
    """State carried over during continue-as-new"""
    total_entities_persisted: int = 0
    total_lifecycle_events: int = 0
    total_artifacts_created: int = 0
    total_checkpoints: int = 0
    
    # Operation counts
    items_created: int = 0
    documents_created: int = 0
    fields_created: int = 0
    relationships_created: int = 0
    
    # Tracking
    start_time: datetime = field(default_factory=datetime.utcnow)
    last_operation_time: Optional[datetime] = None
    continue_count: int = 0
    last_continue_time: Optional[datetime] = None
    
    # Performance metrics
    avg_batch_size: float = 0
    avg_processing_time_ms: float = 0
    total_batches: int = 0
    
    # Error tracking
    failed_operations: int = 0
    last_error: Optional[str] = None
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for serialization"""
        return {
            "total_entities_persisted": self.total_entities_persisted,
            "total_lifecycle_events": self.total_lifecycle_events,
            "total_artifacts_created": self.total_artifacts_created,
            "total_checkpoints": self.total_checkpoints,
            "items_created": self.items_created,
            "documents_created": self.documents_created,
            "fields_created": self.fields_created,
            "relationships_created": self.relationships_created,
            "start_time": self.start_time.isoformat(),
            "last_operation_time": self.last_operation_time.isoformat() if self.last_operation_time else None,
            "continue_count": self.continue_count,
            "last_continue_time": self.last_continue_time.isoformat() if self.last_continue_time else None,
            "avg_batch_size": self.avg_batch_size,
            "avg_processing_time_ms": self.avg_processing_time_ms,
            "total_batches": self.total_batches,
            "failed_operations": self.failed_operations,
            "last_error": self.last_error,
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "PersistenceState":
        """Create from dictionary"""
        state = cls()
        for key, value in data.items():
            if key in ["start_time", "last_operation_time", "last_continue_time"]:
                if value:
                    setattr(state, key, datetime.fromisoformat(value))
            else:
                setattr(state, key, value)
        return state

@dataclass
class EntityBatch:
    """Batch of entities for persistence"""
    batch_id: str
    items: List[Dict[str, Any]] = field(default_factory=list)
    documents: List[Dict[str, Any]] = field(default_factory=list)
    fields: List[Dict[str, Any]] = field(default_factory=list)
    relationships: List[Dict[str, Any]] = field(default_factory=list)
    source_metadata: Dict[str, Any] = field(default_factory=dict)
    timestamp: datetime = field(default_factory=datetime.utcnow)

@dataclass
class LifecycleEvent:
    """Lifecycle tracking event"""
    event_type: str
    entity_type: str  # workflow or step
    entity_id: str
    status: str
    metadata: Dict[str, Any]
    timestamp: datetime = field(default_factory=datetime.utcnow)
```

### 2. Create Main Persistence Workflow
Create `agent/domains/persistence/workflows/persistence_workflow.py`:

```python
from dataclasses import dataclass
from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta
import json
import asyncio
from uuid import uuid4
from temporalio import workflow
from temporalio.common import RetryPolicy
from ..models.persistence_state import (
    PersistenceState,
    EntityBatch,
    LifecycleEvent,
    PersistenceOperation,
)

@workflow.defn
class PersistenceWorkflow:
    """
    Long-running workflow that handles entity persistence and lifecycle tracking.
    Uses TypeScript activities for database operations.
    """
    
    # Configuration constants
    MAX_OPERATIONS_PER_RUN = 10000  # Continue-as-new after this many operations
    MAX_HISTORY_EVENTS = 20000  # Safety limit on history size
    BATCH_SIZE = 100  # Number of entities to persist in one activity
    BATCH_TIMEOUT = timedelta(seconds=5)  # Time to wait for batch accumulation
    
    def __init__(self):
        self.state: PersistenceState = None
        self.current_run_operations = 0
        self.should_continue = True
        
        # Batching buffers
        self.entity_buffer: List[EntityBatch] = []
        self.lifecycle_buffer: List[LifecycleEvent] = []
        self.last_flush_time = None
        
    @workflow.run
    async def run(self, state: Optional[Dict[str, Any]] = None) -> None:
        """
        Main workflow execution. Processes persistence signals
        and continues-as-new periodically to avoid history growth.
        """
        
        # Initialize or restore state
        if state:
            self.state = PersistenceState.from_dict(state)
            self.state.continue_count += 1
            self.state.last_continue_time = workflow.now()
        else:
            self.state = PersistenceState(start_time=workflow.now())
        
        self.current_run_operations = 0
        self.last_flush_time = workflow.now()
        
        workflow.logger.info(
            f"Starting persistence workflow run #{self.state.continue_count}. "
            f"Total entities: {self.state.total_entities_persisted}, "
            f"Total lifecycle events: {self.state.total_lifecycle_events}"
        )
        
        # Set up periodic flush timer
        flush_task = asyncio.create_task(self._periodic_flush())
        
        try:
            # Main processing loop
            while self.should_continue and self.current_run_operations < self.MAX_OPERATIONS_PER_RUN:
                # Wait for signals or timeout
                try:
                    await workflow.wait_condition(
                        lambda: (
                            len(self.entity_buffer) >= self.BATCH_SIZE or
                            len(self.lifecycle_buffer) >= self.BATCH_SIZE or
                            not self.should_continue or
                            self.current_run_operations >= self.MAX_OPERATIONS_PER_RUN
                        ),
                        timeout=self.BATCH_TIMEOUT
                    )
                except asyncio.TimeoutError:
                    pass  # Continue to check buffers
                
                # Process batched operations
                if self.entity_buffer or self.lifecycle_buffer:
                    await self._flush_buffers()
                
                # Check if we should continue-as-new
                if self._approaching_history_limit():
                    workflow.logger.info("Approaching history limit, preparing to continue-as-new")
                    break
            
        finally:
            # Cancel flush timer
            flush_task.cancel()
            
            # Final flush before continue-as-new
            await self._flush_buffers()
        
        # Log statistics before continue-as-new
        workflow.logger.info(
            f"Completing run #{self.state.continue_count}. "
            f"Operations this run: {self.current_run_operations}, "
            f"Total entities: {self.state.total_entities_persisted}, "
            f"Failed operations: {self.state.failed_operations}"
        )
        
        # Continue as new with updated state
        if self.should_continue:
            workflow.continue_as_new(self.state.to_dict())
        else:
            workflow.logger.info("Workflow shutdown requested, ending execution")
    
    async def _periodic_flush(self):
        """Periodically flush buffers to avoid data loss"""
        while self.should_continue:
            await asyncio.sleep(self.BATCH_TIMEOUT.total_seconds())
            
            time_since_flush = workflow.now() - self.last_flush_time
            if time_since_flush >= self.BATCH_TIMEOUT:
                await self._flush_buffers()
    
    async def _flush_buffers(self):
        """Flush entity and lifecycle buffers to database"""
        start_time = workflow.now()
        
        # Process entity batches
        if self.entity_buffer:
            batch_count = len(self.entity_buffer)
            for batch in self.entity_buffer:
                await self._persist_entity_batch(batch)
            self.entity_buffer.clear()
            
            # Update metrics
            self._update_metrics(batch_count, workflow.now() - start_time)
        
        # Process lifecycle events
        if self.lifecycle_buffer:
            await self._persist_lifecycle_events(self.lifecycle_buffer)
            self.lifecycle_buffer.clear()
        
        self.last_flush_time = workflow.now()
    
    async def _persist_entity_batch(self, batch: EntityBatch):
        """Persist a batch of entities using TypeScript activities"""
        
        try:
            # Persist items
            if batch.items:
                result = await workflow.execute_activity(
                    "persistItems",  # TypeScript activity
                    {
                        "items": batch.items,
                        "metadata": batch.source_metadata,
                    },
                    start_to_close_timeout=timedelta(seconds=30),
                    retry_policy=RetryPolicy(
                        maximum_attempts=3,
                        backoff_coefficient=2,
                    ),
                )
                self.state.items_created += result.get("count", 0)
                self.state.total_entities_persisted += result.get("count", 0)
            
            # Persist documents
            if batch.documents:
                result = await workflow.execute_activity(
                    "persistDocuments",  # TypeScript activity
                    {
                        "documents": batch.documents,
                        "metadata": batch.source_metadata,
                    },
                    start_to_close_timeout=timedelta(seconds=30),
                    retry_policy=RetryPolicy(maximum_attempts=3),
                )
                self.state.documents_created += result.get("count", 0)
                self.state.total_entities_persisted += result.get("count", 0)
            
            # Persist fields
            if batch.fields:
                result = await workflow.execute_activity(
                    "persistFields",  # TypeScript activity
                    {
                        "fields": batch.fields,
                        "metadata": batch.source_metadata,
                    },
                    start_to_close_timeout=timedelta(seconds=30),
                    retry_policy=RetryPolicy(maximum_attempts=3),
                )
                self.state.fields_created += result.get("count", 0)
                self.state.total_entities_persisted += result.get("count", 0)
            
            # Create relationships
            if batch.relationships:
                result = await workflow.execute_activity(
                    "createRelationships",  # TypeScript activity
                    {
                        "relationships": batch.relationships,
                        "metadata": batch.source_metadata,
                    },
                    start_to_close_timeout=timedelta(seconds=30),
                    retry_policy=RetryPolicy(maximum_attempts=3),
                )
                self.state.relationships_created += result.get("count", 0)
            
            self.current_run_operations += 1
            self.state.last_operation_time = workflow.now()
            
        except Exception as e:
            workflow.logger.error(f"Failed to persist entity batch {batch.batch_id}: {e}")
            self.state.failed_operations += 1
            self.state.last_error = str(e)
    
    async def _persist_lifecycle_events(self, events: List[LifecycleEvent]):
        """Persist lifecycle tracking events"""
        
        try:
            # Group events by type for efficient processing
            workflow_events = [e for e in events if e.entity_type == "workflow"]
            step_events = [e for e in events if e.entity_type == "step"]
            
            # Persist workflow lifecycle events
            if workflow_events:
                await workflow.execute_activity(
                    "persistWorkflowLifecycle",  # TypeScript activity
                    {
                        "events": [
                            {
                                "event_type": e.event_type,
                                "entity_id": e.entity_id,
                                "status": e.status,
                                "metadata": e.metadata,
                                "timestamp": e.timestamp.isoformat(),
                            }
                            for e in workflow_events
                        ],
                    },
                    start_to_close_timeout=timedelta(seconds=30),
                    retry_policy=RetryPolicy(maximum_attempts=3),
                )
                self.state.total_lifecycle_events += len(workflow_events)
            
            # Persist step lifecycle events
            if step_events:
                await workflow.execute_activity(
                    "persistStepLifecycle",  # TypeScript activity
                    {
                        "events": [
                            {
                                "event_type": e.event_type,
                                "entity_id": e.entity_id,
                                "status": e.status,
                                "metadata": e.metadata,
                                "timestamp": e.timestamp.isoformat(),
                            }
                            for e in step_events
                        ],
                    },
                    start_to_close_timeout=timedelta(seconds=30),
                    retry_policy=RetryPolicy(maximum_attempts=3),
                )
                self.state.total_lifecycle_events += len(step_events)
            
            self.current_run_operations += 1
            self.state.last_operation_time = workflow.now()
            
        except Exception as e:
            workflow.logger.error(f"Failed to persist lifecycle events: {e}")
            self.state.failed_operations += 1
            self.state.last_error = str(e)
    
    def _update_metrics(self, batch_count: int, processing_time: timedelta):
        """Update performance metrics"""
        processing_time_ms = processing_time.total_seconds() * 1000
        
        self.state.total_batches += batch_count
        
        if self.state.total_batches == 1:
            self.state.avg_batch_size = batch_count
            self.state.avg_processing_time_ms = processing_time_ms
        else:
            # Running average
            self.state.avg_batch_size = (
                (self.state.avg_batch_size * (self.state.total_batches - 1) + batch_count)
                / self.state.total_batches
            )
            self.state.avg_processing_time_ms = (
                (self.state.avg_processing_time_ms * (self.state.total_batches - 1) + processing_time_ms)
                / self.state.total_batches
            )
    
    def _approaching_history_limit(self) -> bool:
        """Check if approaching history event limit"""
        estimated_events = self.current_run_operations * 20  # Estimate events per operation
        return estimated_events > (self.MAX_HISTORY_EVENTS * 0.8)
    
    @workflow.signal
    async def persist_entities(self, data: Dict[str, Any]) -> None:
        """Signal to persist detected entities"""
        batch = EntityBatch(
            batch_id=str(uuid4()),
            items=data.get("items", []),
            documents=data.get("documents", []),
            fields=data.get("fields", []),
            relationships=data.get("relationships", []),
            source_metadata={
                "source": data.get("source"),
                "source_id": data.get("source_id"),
                "run_id": data.get("run_id"),
                "execution_id": data.get("execution_id"),
                "detected_at": data.get("detected_at"),
            },
            timestamp=workflow.now(),
        )
        
        self.entity_buffer.append(batch)
        
        # Flush if buffer is full
        if len(self.entity_buffer) >= self.BATCH_SIZE:
            await self._flush_buffers()
    
    @workflow.signal
    async def track_lifecycle(self, data: Dict[str, Any]) -> None:
        """Signal to track lifecycle events"""
        event_type = data.get("event_type", "")
        
        # Determine entity type from event
        entity_type = "workflow" if "workflow" in event_type or "flow" in data else "step"
        entity_id = data.get(f"{entity_type}_execution_id") or data.get("step_execution_id")
        
        event = LifecycleEvent(
            event_type=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            status=data.get("status", "UNKNOWN"),
            metadata=data,
            timestamp=workflow.now(),
        )
        
        self.lifecycle_buffer.append(event)
        
        # Flush if buffer is full
        if len(self.lifecycle_buffer) >= self.BATCH_SIZE:
            await self._flush_buffers()
    
    @workflow.signal
    async def create_artifact(self, data: Dict[str, Any]) -> None:
        """Signal to create artifact record"""
        try:
            result = await workflow.execute_activity(
                "createArtifact",  # TypeScript activity
                data,
                start_to_close_timeout=timedelta(seconds=30),
                retry_policy=RetryPolicy(maximum_attempts=3),
            )
            self.state.total_artifacts_created += 1
            workflow.logger.info(f"Created artifact: {result.get('id')}")
        except Exception as e:
            workflow.logger.error(f"Failed to create artifact: {e}")
            self.state.failed_operations += 1
    
    @workflow.signal
    async def create_checkpoint(self, data: Dict[str, Any]) -> None:
        """Signal to create checkpoint"""
        try:
            result = await workflow.execute_activity(
                "createCheckpoint",  # TypeScript activity
                data,
                start_to_close_timeout=timedelta(seconds=30),
                retry_policy=RetryPolicy(maximum_attempts=3),
            )
            self.state.total_checkpoints += 1
            workflow.logger.info(f"Created checkpoint: {result.get('id')}")
        except Exception as e:
            workflow.logger.error(f"Failed to create checkpoint: {e}")
            self.state.failed_operations += 1
    
    @workflow.signal
    async def shutdown(self) -> None:
        """Gracefully shutdown the workflow"""
        workflow.logger.info("Shutdown signal received")
        self.should_continue = False
    
    @workflow.query
    def get_status(self) -> Dict[str, Any]:
        """Query handler for current status"""
        return {
            "state": self.state.to_dict() if self.state else {},
            "current_run": {
                "operations": self.current_run_operations,
                "max_operations": self.MAX_OPERATIONS_PER_RUN,
                "progress_percent": (self.current_run_operations / self.MAX_OPERATIONS_PER_RUN) * 100,
            },
            "buffers": {
                "entity_buffer_size": len(self.entity_buffer),
                "lifecycle_buffer_size": len(self.lifecycle_buffer),
            },
            "should_continue": self.should_continue,
        }
    
    @workflow.query
    def get_metrics(self) -> Dict[str, Any]:
        """Query handler for metrics"""
        if not self.state:
            return {}
        
        uptime = (workflow.now() - self.state.start_time).total_seconds()
        
        return {
            "entities": {
                "total": self.state.total_entities_persisted,
                "items": self.state.items_created,
                "documents": self.state.documents_created,
                "fields": self.state.fields_created,
                "relationships": self.state.relationships_created,
            },
            "lifecycle": {
                "total_events": self.state.total_lifecycle_events,
            },
            "artifacts": {
                "total": self.state.total_artifacts_created,
            },
            "checkpoints": {
                "total": self.state.total_checkpoints,
            },
            "performance": {
                "entities_per_second": self.state.total_entities_persisted / max(1, uptime),
                "avg_batch_size": self.state.avg_batch_size,
                "avg_processing_time_ms": self.state.avg_processing_time_ms,
            },
            "errors": {
                "failed_operations": self.state.failed_operations,
                "last_error": self.state.last_error,
            },
        }
```

## Acceptance Criteria

1. **Signal Processing**
   - [ ] Receives and processes persist_entities signals
   - [ ] Receives and processes track_lifecycle signals
   - [ ] Receives and processes create_artifact signals
   - [ ] Receives and processes create_checkpoint signals
   - [ ] Handles shutdown signal gracefully

2. **Batching & Performance**
   - [ ] Batches entities for efficient persistence
   - [ ] Flushes buffers periodically or when full
   - [ ] Tracks performance metrics
   - [ ] Minimizes database round trips

3. **Continue-As-New Pattern**
   - [ ] Continues after MAX_OPERATIONS_PER_RUN operations
   - [ ] State properly preserved across runs
   - [ ] No history overflow errors
   - [ ] Flushes buffers before continue

4. **TypeScript Activity Integration**
   - [ ] Calls TypeScript activities for all database operations
   - [ ] Handles activity failures with retries
   - [ ] Passes correct parameters to activities
   - [ ] Processes activity results correctly

## Testing Requirements

1. **Unit Tests**
   ```python
   async def test_entity_batching():
       """Test entity batching logic"""
       workflow = PersistenceWorkflow()
       # Send multiple persist_entities signals
       # Verify batching behavior
   
   async def test_lifecycle_tracking():
       """Test lifecycle event processing"""
       # Send lifecycle events
       # Verify correct persistence
   
   async def test_continue_as_new():
       """Test continue-as-new trigger"""
       # Process MAX_OPERATIONS_PER_RUN operations
       # Verify continue-as-new called
   ```

2. **Integration Tests**
   - Start workflow with mock TypeScript activities
   - Send various signals
   - Verify correct activity calls
   - Test error handling and retries

3. **Load Tests**
   - Send 10,000 entities per minute
   - Verify batching efficiency
   - Check memory usage
   - Measure persistence latency

## Dependencies
- temporalio SDK
- TypeScript activities for database operations
- Python dataclasses for state management
- asyncio for async operations

## Notes
- All database operations delegated to TypeScript activities
- Batching critical for performance at scale
- State management ensures no data loss
- Graceful degradation on activity failures