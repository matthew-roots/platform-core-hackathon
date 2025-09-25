"""
Temporal persistence configuration module.

This module provides configuration for persistence workers and workflows,
supporting high-volume entity persistence with proper timeout and retry configurations.
"""

import os
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Dict, List, Optional, Any
from temporalio.common import RetryPolicy


@dataclass
class TemporalConfig:
    """Temporal cluster connection configuration."""
    
    url: str = "localhost:7233"
    namespace: str = "default"
    api_key: Optional[str] = None
    task_queue: str = "persistence-task-queue"
    tls_enabled: bool = False
    max_concurrent_activities: int = 100
    max_concurrent_workflows: int = 1000


@dataclass
class WorkflowConfig:
    """Workflow execution configuration."""
    
    # Workflow timeouts
    execution_timeout: timedelta = timedelta(hours=24)
    run_timeout: timedelta = timedelta(hours=1) 
    task_timeout: timedelta = timedelta(seconds=30)
    
    # Continue-as-new thresholds
    max_events_per_run: int = 50000
    max_entities_per_run: int = 10000
    max_runtime_hours: int = 1
    
    # Workflow retry policy
    retry_policy: RetryPolicy = field(default_factory=lambda: RetryPolicy(
        maximum_attempts=3,
        initial_interval=timedelta(seconds=1),
        maximum_interval=timedelta(minutes=5),
        backoff_coefficient=2.0,
        non_retryable_error_types=["ValueError", "TypeError"]
    ))


@dataclass
class BatchConfig:
    """Batch processing configuration."""
    
    # Batch sizes
    max_batch_size: int = 1000
    min_batch_size: int = 10
    batch_timeout_seconds: int = 30
    
    # Parallel processing
    max_parallel_batches: int = 10
    batch_processing_concurrency: int = 5
    
    # Buffer settings
    buffer_size: int = 5000
    flush_interval_seconds: int = 10


@dataclass
class ActivityConfig:
    """Activity execution configuration."""
    
    # Activity timeouts
    start_to_close_timeout: timedelta = timedelta(minutes=10)
    schedule_to_close_timeout: timedelta = timedelta(minutes=15)
    heartbeat_timeout: timedelta = timedelta(seconds=30)
    
    # Retry policy for activities
    retry_policy: RetryPolicy = field(default_factory=lambda: RetryPolicy(
        maximum_attempts=5,
        initial_interval=timedelta(seconds=1),
        maximum_interval=timedelta(minutes=2),
        backoff_coefficient=2.0,
        non_retryable_error_types=["ValueError", "TypeError", "ValidationError"]
    ))
    
    # Concurrent execution
    max_concurrent_activities: int = 100


@dataclass
class PersistenceConfig:
    """
    Comprehensive configuration for Temporal persistence workflows and activities.
    
    This configuration supports:
    - Long-running workflows with continue-as-new patterns
    - High-volume entity persistence
    - Both Python and TypeScript workers
    - Proper timeout and retry configurations
    - Environment-based configuration overrides
    """
    
    temporal: TemporalConfig = field(default_factory=TemporalConfig)
    workflow: WorkflowConfig = field(default_factory=WorkflowConfig)
    batch: BatchConfig = field(default_factory=BatchConfig)
    activity: ActivityConfig = field(default_factory=ActivityConfig)
    
    @classmethod
    def from_env(cls) -> "PersistenceConfig":
        """Create configuration from environment variables."""
        
        def get_env_bool(key: str, default: bool) -> bool:
            value = os.getenv(key)
            if value is None:
                return default
            return value.lower() in ("true", "1", "yes", "on")
        
        def get_env_int(key: str, default: int) -> int:
            value = os.getenv(key)
            if value is None:
                return default
            return int(value)
        
        def get_env_timedelta_seconds(key: str, default: timedelta) -> timedelta:
            value = os.getenv(key)
            if value is None:
                return default
            return timedelta(seconds=int(value))
        
        def get_env_timedelta_minutes(key: str, default: timedelta) -> timedelta:
            value = os.getenv(key)
            if value is None:
                return default
            return timedelta(minutes=int(value))
        
        def get_env_timedelta_hours(key: str, default: timedelta) -> timedelta:
            value = os.getenv(key)
            if value is None:
                return default
            return timedelta(hours=int(value))
        
        # Temporal configuration
        temporal = TemporalConfig(
            url=os.getenv("PERSISTENCE_TEMPORAL_URL", "localhost:7233"),
            namespace=os.getenv("PERSISTENCE_TEMPORAL_NAMESPACE", "default"),
            api_key=os.getenv("PERSISTENCE_TEMPORAL_API_KEY"),
            task_queue=os.getenv("PERSISTENCE_TEMPORAL_TASK_QUEUE", "persistence-task-queue"),
            tls_enabled=get_env_bool("PERSISTENCE_TEMPORAL_TLS_ENABLED", False),
            max_concurrent_activities=get_env_int("PERSISTENCE_TEMPORAL_MAX_CONCURRENT_ACTIVITIES", 100),
            max_concurrent_workflows=get_env_int("PERSISTENCE_TEMPORAL_MAX_CONCURRENT_WORKFLOWS", 1000)
        )
        
        # Workflow configuration
        workflow = WorkflowConfig(
            execution_timeout=get_env_timedelta_hours("PERSISTENCE_WORKFLOW_EXECUTION_TIMEOUT_HOURS", timedelta(hours=24)),
            run_timeout=get_env_timedelta_hours("PERSISTENCE_WORKFLOW_RUN_TIMEOUT_HOURS", timedelta(hours=1)),
            task_timeout=get_env_timedelta_seconds("PERSISTENCE_WORKFLOW_TASK_TIMEOUT_SECONDS", timedelta(seconds=30)),
            max_events_per_run=get_env_int("PERSISTENCE_WORKFLOW_MAX_EVENTS_PER_RUN", 50000),
            max_entities_per_run=get_env_int("PERSISTENCE_WORKFLOW_MAX_ENTITIES_PER_RUN", 10000),
            max_runtime_hours=get_env_int("PERSISTENCE_WORKFLOW_MAX_RUNTIME_HOURS", 1)
        )
        
        # Batch configuration
        batch = BatchConfig(
            max_batch_size=get_env_int("PERSISTENCE_BATCH_MAX_SIZE", 1000),
            min_batch_size=get_env_int("PERSISTENCE_BATCH_MIN_SIZE", 10),
            batch_timeout_seconds=get_env_int("PERSISTENCE_BATCH_TIMEOUT_SECONDS", 30),
            max_parallel_batches=get_env_int("PERSISTENCE_BATCH_MAX_PARALLEL", 10),
            batch_processing_concurrency=get_env_int("PERSISTENCE_BATCH_CONCURRENCY", 5),
            buffer_size=get_env_int("PERSISTENCE_BATCH_BUFFER_SIZE", 5000),
            flush_interval_seconds=get_env_int("PERSISTENCE_BATCH_FLUSH_INTERVAL_SECONDS", 10)
        )
        
        # Activity configuration
        activity = ActivityConfig(
            start_to_close_timeout=get_env_timedelta_minutes("PERSISTENCE_ACTIVITY_START_TO_CLOSE_TIMEOUT_MINUTES", timedelta(minutes=10)),
            schedule_to_close_timeout=get_env_timedelta_minutes("PERSISTENCE_ACTIVITY_SCHEDULE_TO_CLOSE_TIMEOUT_MINUTES", timedelta(minutes=15)),
            heartbeat_timeout=get_env_timedelta_seconds("PERSISTENCE_ACTIVITY_HEARTBEAT_TIMEOUT_SECONDS", timedelta(seconds=30)),
            max_concurrent_activities=get_env_int("PERSISTENCE_ACTIVITY_MAX_CONCURRENT", 100)
        )
        
        return cls(
            temporal=temporal,
            workflow=workflow,
            batch=batch,
            activity=activity,
        )
    
    def to_activity_options(self) -> Dict[str, Any]:
        """Convert configuration to Temporal activity options."""
        return {
            "start_to_close_timeout": self.activity.start_to_close_timeout,
            "schedule_to_close_timeout": self.activity.schedule_to_close_timeout,
            "heartbeat_timeout": self.activity.heartbeat_timeout,
            "retry_policy": self.activity.retry_policy
        }
    
    def to_workflow_options(self) -> Dict[str, Any]:
        """Convert configuration to Temporal workflow options."""
        return {
            "execution_timeout": self.workflow.execution_timeout,
            "run_timeout": self.workflow.run_timeout,
            "task_timeout": self.workflow.task_timeout,
            "retry_policy": self.workflow.retry_policy
        }


# Global persistence configuration instance
persistence_config: PersistenceConfig = PersistenceConfig.from_env()