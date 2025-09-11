"""
Signal and query definitions for Temporal persistence workflows.

This module defines all signals and queries used by persistence workflows,
including entity persistence, lifecycle tracking, checkpointing, and batch operations.
"""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional, Any, Union
from enum import Enum


class EntityType(str, Enum):
    """Supported entity types for persistence."""
    
    WORKFLOW = "workflow"
    ACTIVITY = "activity"
    EVENT = "event"
    SIGNAL = "signal"
    QUERY = "query"
    TASK = "task"
    EXECUTION = "execution"
    USER_DATA = "user_data"
    METADATA = "metadata"


class LifecycleEvent(str, Enum):
    """Lifecycle events for tracking entity states."""
    
    CREATED = "created"
    STARTED = "started"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    TIMEOUT = "timeout"
    RETRYING = "retrying"
    PAUSED = "paused"
    RESUMED = "resumed"


@dataclass
class EntityData:
    """Data structure for a single entity to be persisted."""
    
    # Required fields
    entity_id: str
    entity_type: EntityType
    data: Dict[str, Any]
    
    # Optional metadata
    source_workflow_id: Optional[str] = None
    source_activity_id: Optional[str] = None
    parent_entity_id: Optional[str] = None
    
    # Timestamps
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = None
    
    # Processing metadata
    version: int = 1
    checksum: Optional[str] = None
    tags: Dict[str, str] = field(default_factory=dict)


@dataclass
class PersistEntitiesSignal:
    """Signal for persisting detected entities."""
    
    # Entity data
    entities: List[EntityData]
    
    # Processing options
    batch_id: Optional[str] = None
    priority: int = 0  # Higher values = higher priority
    force_immediate: bool = False  # Skip batching and process immediately
    
    # Metadata
    source_workflow_id: str = ""
    source_activity_id: Optional[str] = None
    signal_id: str = field(default_factory=lambda: f"persist_{datetime.now(timezone.utc).timestamp()}")
    timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    
    @property
    def entity_count(self) -> int:
        """Get the number of entities in this signal."""
        return len(self.entities)


@dataclass
class RecordLifecycleSignal:
    """Signal for recording lifecycle events."""
    
    # Entity identification
    entity_id: str
    entity_type: EntityType
    
    # Lifecycle information
    event: LifecycleEvent
    previous_event: Optional[LifecycleEvent] = None
    
    # Context data
    context: Dict[str, Any] = field(default_factory=dict)
    error_details: Optional[Dict[str, Any]] = None
    
    # Timing information
    event_timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    duration_ms: Optional[int] = None  # Duration since previous event
    
    # Source information
    source_workflow_id: str = ""
    source_activity_id: Optional[str] = None


@dataclass
class PersistenceStats:
    """Query response containing workflow statistics and status."""
    
    # Workflow state
    workflow_id: str
    workflow_status: str  # "running", "completed", "failed", "paused"
    start_time: datetime
    last_activity_time: datetime
    uptime_seconds: int
    
    # Entity processing statistics
    total_entities_processed: int = 0
    entities_pending: int = 0
    entities_failed: int = 0
    entities_by_type: Dict[EntityType, int] = field(default_factory=dict)
    
    # Performance metrics
    avg_processing_time_ms: float = 0.0
    throughput_entities_per_second: float = 0.0
    
    # Error statistics
    total_errors: int = 0
    recent_errors: List[Dict[str, Any]] = field(default_factory=list)
    
    # Continue-as-new tracking
    continue_as_new_count: int = 0
    events_in_current_run: int = 0
    entities_in_current_run: int = 0
    runtime_current_run_minutes: int = 0


# Signal type union for type hints
PersistenceSignal = Union[
    PersistEntitiesSignal,
    RecordLifecycleSignal,
]