"""
Persistence workflow state models for Temporal workflows.

This module defines the data structures for managing persistence operations,
entity batching, lifecycle tracking, and workflow state management across
continue-as-new operations.
"""

from enum import Enum
from dataclasses import dataclass, field
from typing import Dict, List, Any, Optional
from datetime import datetime


class PersistenceOperation(str, Enum):
    """Enumeration of persistence operation types."""
    
    PERSIST_ITEMS = "persist_items"
    PERSIST_DOCUMENTS = "persist_documents"
    PERSIST_FIELDS = "persist_fields"
    CREATE_RELATIONSHIPS = "create_relationships"
    TRACK_WORKFLOW_LIFECYCLE = "track_workflow_lifecycle"
    TRACK_STEP_LIFECYCLE = "track_step_lifecycle"
    CREATE_ARTIFACT = "create_artifact"
    CREATE_CHECKPOINT = "create_checkpoint"


@dataclass
class EntityBatch:
    """Represents a batch of entities for persistence operations."""
    
    operation: PersistenceOperation
    entities: List[Dict[str, Any]]
    metadata: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None
    
    def __len__(self) -> int:
        """Return the number of entities in the batch."""
        return len(self.entities)
    
    def is_full(self, batch_size: int) -> bool:
        """Check if the batch has reached the specified size."""
        return len(self.entities) >= batch_size


@dataclass
class LifecycleEvent:
    """Represents a workflow or step lifecycle event."""
    
    event_type: str  # e.g., "workflow_started", "step_completed"
    workflow_id: str
    step_id: Optional[str] = None
    status: str = "active"
    metadata: Optional[Dict[str, Any]] = None
    timestamp: Optional[datetime] = None


@dataclass
class PersistenceMetrics:
    """Performance metrics for the persistence workflow."""
    
    total_operations: int = 0
    total_entities_processed: int = 0
    total_batches_processed: int = 0
    operations_by_type: Dict[PersistenceOperation, int] = field(default_factory=dict)
    last_flush_time: Optional[datetime] = None
    workflow_start_time: Optional[datetime] = None
    
    def increment_operation(self, operation: PersistenceOperation, entity_count: int = 1):
        """Increment operation counters."""
        self.total_operations += 1
        self.total_entities_processed += entity_count
        self.operations_by_type[operation] = self.operations_by_type.get(operation, 0) + 1
    
    def increment_batch(self):
        """Increment batch counter."""
        self.total_batches_processed += 1
        self.last_flush_time = None  # Will be set by workflow using workflow.now()


@dataclass
class PersistenceState:
    """
    State object for the persistence workflow, designed to be preserved
    across continue-as-new operations.
    """
    
    # Operation tracking
    operation_count: int = 0
    max_operations_per_run: int = 10000
    
    # Batching configuration
    batch_size: int = 100
    
    # Pending entity batches by operation type
    pending_batches: Dict[PersistenceOperation, List[Dict[str, Any]]] = field(
        default_factory=lambda: {op: [] for op in PersistenceOperation}
    )
    
    # Workflow status
    is_shutting_down: bool = False
    workflow_start_time: Optional[datetime] = None
    
    # Performance metrics
    metrics: PersistenceMetrics = field(default_factory=PersistenceMetrics)
    
    # Lifecycle events buffer
    lifecycle_events: List[LifecycleEvent] = field(default_factory=list)
    
    # Workflow ID to flow execution ID mapping
    workflow_execution_mappings: Dict[str, str] = field(default_factory=dict)
    
    def should_continue_as_new(self) -> bool:
        """
        Determine if the workflow should continue as new based on operation count.
        """
        return self.operation_count >= self.max_operations_per_run
    
    def get_batch_for_operation(self, operation: PersistenceOperation) -> EntityBatch:
        """
        Get the current batch for the specified operation type.
        Creates a new batch if none exists.
        """
        entities = self.pending_batches.get(operation, [])
        return EntityBatch(
            operation=operation,
            entities=entities,
            metadata={"created_in_state": True},
            created_at=None  # Will be set by workflow if needed
        )
    
    def add_entity_to_batch(self, operation: PersistenceOperation, entity: Dict[str, Any]) -> bool:
        """
        Add an entity to the pending batch for the specified operation.
        Returns True if the batch is now full and should be processed.
        """
        if operation not in self.pending_batches:
            self.pending_batches[operation] = []
        
        self.pending_batches[operation].append(entity)
        return len(self.pending_batches[operation]) >= self.batch_size
    
    def get_and_clear_batch(self, operation: PersistenceOperation) -> EntityBatch:
        """
        Get the current batch for an operation and clear it from pending batches.
        """
        entities = self.pending_batches.get(operation, [])
        self.pending_batches[operation] = []
        
        return EntityBatch(
            operation=operation,
            entities=entities,
            metadata={"batch_size": len(entities)},
            created_at=None  # Will be set by workflow if needed
        )
    
    def has_pending_entities(self) -> bool:
        """Check if there are any pending entities in any batch."""
        return any(entities for entities in self.pending_batches.values())
    
    def get_pending_entity_count(self) -> int:
        """Get the total number of pending entities across all batches."""
        return sum(len(entities) for entities in self.pending_batches.values())
    
    def add_lifecycle_event(self, event: LifecycleEvent):
        """Add a lifecycle event to the buffer."""
        self.lifecycle_events.append(event)
    
    def get_and_clear_lifecycle_events(self) -> List[LifecycleEvent]:
        """Get all lifecycle events and clear the buffer."""
        events = self.lifecycle_events.copy()
        self.lifecycle_events.clear()
        return events
    
    def increment_operation(self):
        """Increment the operation counter."""
        self.operation_count += 1
    
    def get_status_summary(self) -> Dict[str, Any]:
        """Get a summary of the current workflow status."""
        return {
            "operation_count": self.operation_count,
            "max_operations_per_run": self.max_operations_per_run,
            "pending_entity_count": self.get_pending_entity_count(),
            "pending_batches": {
                op.value: len(entities) 
                for op, entities in self.pending_batches.items() 
                if entities
            },
            "is_shutting_down": self.is_shutting_down,
            "workflow_start_time": self.workflow_start_time,
            "should_continue_as_new": self.should_continue_as_new(),
            "lifecycle_events_count": len(self.lifecycle_events)
        }