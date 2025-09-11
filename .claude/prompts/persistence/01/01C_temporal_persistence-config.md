# Temporal Persistence Configuration

## Objective
Configure Temporal workers and workflows to support the persistence layer, including task queue setup, worker configuration, activity timeouts, and signal definitions for entity persistence.

## Context
The persistence system requires specific Temporal configuration to handle high-volume entity persistence, lifecycle tracking, and long-running workflows with continue-as-new patterns. Configuration must support both Python and TypeScript workers.

## Implementation Requirements

### 1. Create Persistence Configuration Module
Create `agent/core/persistence/config.py`:

```python
from dataclasses import dataclass
from typing import Optional, Dict, Any
from datetime import timedelta
import os

@dataclass
class PersistenceConfig:
    """Configuration for the persistence layer"""
    
    # Temporal configuration
    task_queue: str = "persistence-queue"
    activity_task_queue: str = "persistence-activities"
    namespace: str = os.getenv("TEMPORAL_NAMESPACE", "default")
    
    # Workflow configuration
    workflow_id: str = "persistence-workflow"
    workflow_execution_timeout: timedelta = timedelta(days=365)  # Long-running
    workflow_run_timeout: timedelta = timedelta(hours=24)
    workflow_task_timeout: timedelta = timedelta(minutes=1)
    
    # Continue-as-new thresholds
    max_signals_per_run: int = 5000
    max_history_length: int = 10000
    max_run_duration: timedelta = timedelta(hours=12)
    
    # Batching configuration
    batch_size: int = 100
    batch_timeout: timedelta = timedelta(seconds=1)
    max_batch_retries: int = 3
    
    # Activity timeouts
    activity_start_to_close_timeout: timedelta = timedelta(minutes=5)
    activity_schedule_to_close_timeout: timedelta = timedelta(minutes=10)
    activity_heartbeat_timeout: timedelta = timedelta(seconds=30)
    activity_retry_initial_interval: timedelta = timedelta(seconds=1)
    activity_retry_max_interval: timedelta = timedelta(minutes=1)
    activity_retry_max_attempts: int = 3
    
    # Signal definitions
    SIGNAL_PERSIST_ENTITIES = "persist_entities"
    SIGNAL_RECORD_LIFECYCLE = "record_lifecycle"
    SIGNAL_CREATE_CHECKPOINT = "create_checkpoint"
    SIGNAL_PROCESS_BATCH = "process_batch"
    
    # Query definitions
    QUERY_GET_STATS = "get_stats"
    QUERY_GET_PENDING_COUNT = "get_pending_count"
    QUERY_GET_LAST_CHECKPOINT = "get_last_checkpoint"
    
    # Feature flags
    enable_lifecycle_tracking: bool = True
    enable_entity_detection: bool = True
    enable_checkpointing: bool = True
    enable_artifact_storage: bool = True
    enable_batching: bool = True
    enable_redis_cache: bool = True
    
    # Storage configuration
    blob_storage_type: str = os.getenv("BLOB_STORAGE_TYPE", "azure")
    blob_container: str = os.getenv("BLOB_CONTAINER", "artifacts")
    max_inline_content_size: int = 10 * 1024  # 10KB
    artifact_expiration_days: int = 90
    
    # Database configuration
    db_connection_pool_size: int = 20
    db_connection_timeout: int = 30
    db_query_timeout: int = 60
    
    # Redis configuration
    redis_host: str = os.getenv("REDIS_HOST", "localhost")
    redis_port: int = int(os.getenv("REDIS_PORT", "6379"))
    redis_ttl_seconds: int = 3600  # 1 hour
    
    # Monitoring
    enable_metrics: bool = True
    metrics_interval: timedelta = timedelta(minutes=1)
    log_level: str = os.getenv("LOG_LEVEL", "INFO")
    
    @classmethod
    def from_env(cls) -> "PersistenceConfig":
        """Create configuration from environment variables"""
        config = cls()
        
        # Override from environment
        if task_queue := os.getenv("PERSISTENCE_TASK_QUEUE"):
            config.task_queue = task_queue
        if batch_size := os.getenv("PERSISTENCE_BATCH_SIZE"):
            config.batch_size = int(batch_size)
        if max_signals := os.getenv("PERSISTENCE_MAX_SIGNALS_PER_RUN"):
            config.max_signals_per_run = int(max_signals)
        
        return config
    
    def to_activity_options(self) -> Dict[str, Any]:
        """Convert to Temporal activity options"""
        return {
            "start_to_close_timeout": self.activity_start_to_close_timeout,
            "schedule_to_close_timeout": self.activity_schedule_to_close_timeout,
            "heartbeat_timeout": self.activity_heartbeat_timeout,
            "retry_policy": {
                "initial_interval": self.activity_retry_initial_interval,
                "maximum_interval": self.activity_retry_max_interval,
                "maximum_attempts": self.activity_retry_max_attempts,
                "non_retryable_error_types": ["ValueError", "TypeError"],
            }
        }
    
    def to_workflow_options(self) -> Dict[str, Any]:
        """Convert to Temporal workflow options"""
        return {
            "id": self.workflow_id,
            "task_queue": self.task_queue,
            "execution_timeout": self.workflow_execution_timeout,
            "run_timeout": self.workflow_run_timeout,
            "task_timeout": self.workflow_task_timeout,
        }

# Global configuration instance
persistence_config = PersistenceConfig.from_env()
```

### 2. Create Signal and Query Definitions
Create `agent/core/persistence/signals.py`:

```python
from dataclasses import dataclass
from typing import List, Dict, Any, Optional
from datetime import datetime

@dataclass
class PersistEntitiesSignal:
    """Signal to persist detected entities"""
    
    entities: List[Dict[str, Any]]
    entity_type: str  # 'item', 'document', 'field'
    flow_execution_id: str
    step_execution_id: Optional[str]
    tenant_id: str
    metadata: Optional[Dict[str, Any]] = None
    timestamp: datetime = None
    
    def __post_init__(self):
        if self.timestamp is None:
            self.timestamp = datetime.utcnow()

@dataclass
class RecordLifecycleSignal:
    """Signal to record lifecycle events"""
    
    event_type: str  # 'start', 'complete', 'error', 'retry'
    target_type: str  # 'flow' or 'step'
    target_id: str
    flow_id: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    timestamp: datetime = None
    
    def __post_init__(self):
        if self.timestamp is None:
            self.timestamp = datetime.utcnow()

@dataclass
class CreateCheckpointSignal:
    """Signal to create a checkpoint"""
    
    flow_execution_id: str
    step_execution_id: Optional[str]
    run_id: str
    state: Dict[str, Any]
    artifact_ids: Optional[List[str]] = None
    is_restore_point: bool = False
    metadata: Optional[Dict[str, Any]] = None

@dataclass
class ProcessBatchSignal:
    """Signal to process a batch of operations"""
    
    operations: List[Dict[str, Any]]
    priority: int = 0  # Higher priority processed first
    retry_on_failure: bool = True
    metadata: Optional[Dict[str, Any]] = None

@dataclass
class PersistenceStats:
    """Statistics for persistence workflow"""
    
    total_signals_processed: int = 0
    total_entities_persisted: int = 0
    total_lifecycle_events: int = 0
    total_checkpoints: int = 0
    total_errors: int = 0
    current_batch_size: int = 0
    pending_operations: int = 0
    last_continue_as_new: Optional[datetime] = None
    uptime_seconds: float = 0
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "total_signals_processed": self.total_signals_processed,
            "total_entities_persisted": self.total_entities_persisted,
            "total_lifecycle_events": self.total_lifecycle_events,
            "total_checkpoints": self.total_checkpoints,
            "total_errors": self.total_errors,
            "current_batch_size": self.current_batch_size,
            "pending_operations": self.pending_operations,
            "last_continue_as_new": self.last_continue_as_new.isoformat() if self.last_continue_as_new else None,
            "uptime_seconds": self.uptime_seconds,
        }
```

### 3. Create Worker Configuration
Create `agent/core/persistence/worker_config.py`:

```python
from temporalio.worker import Worker
from temporalio.client import Client
from typing import Optional, List, Type
import logging
from .config import persistence_config
from core.interceptors import TelemetryInterceptor

logger = logging.getLogger(__name__)

class PersistenceWorkerConfig:
    """Configuration for persistence workers"""
    
    def __init__(
        self,
        client: Client,
        enable_interceptors: bool = True,
        enable_metrics: bool = True,
    ):
        self.client = client
        self.enable_interceptors = enable_interceptors
        self.enable_metrics = enable_metrics
        self.config = persistence_config
    
    async def create_workflow_worker(self) -> Worker:
        """Create worker for persistence workflow"""
        from .workflow import PersistenceWorkflow
        
        interceptors = []
        if self.enable_interceptors:
            interceptors.append(
                TelemetryInterceptor(
                    temporal_client=self.client,
                    enable_metrics=self.enable_metrics,
                    enable_dual_output=False,  # Avoid recursion
                )
            )
        
        worker = Worker(
            client=self.client,
            task_queue=self.config.task_queue,
            workflows=[PersistenceWorkflow],
            activities=[],  # No Python activities, using TypeScript
            interceptors=interceptors,
            max_concurrent_workflow_tasks=10,
            max_concurrent_activities=0,
            graceful_shutdown_timeout="30s",
        )
        
        logger.info(f"Created persistence workflow worker on queue: {self.config.task_queue}")
        return worker
    
    async def create_activity_worker(self) -> Worker:
        """Create worker for TypeScript persistence activities"""
        # This would be implemented in TypeScript
        # Python side just needs to know about the task queue
        logger.info(f"TypeScript activity worker should connect to queue: {self.config.activity_task_queue}")
        return None
    
    def get_client_options(self) -> dict:
        """Get Temporal client options"""
        return {
            "namespace": self.config.namespace,
            "data_converter": self._get_data_converter(),
        }
    
    def _get_data_converter(self):
        """Get custom data converter if needed"""
        from temporalio.converter import default_data_converter
        return default_data_converter
    
    async def validate_connection(self) -> bool:
        """Validate Temporal connection"""
        try:
            await self.client.service_client.describe_namespace(
                namespace=self.config.namespace
            )
            logger.info(f"Connected to Temporal namespace: {self.config.namespace}")
            return True
        except Exception as e:
            logger.error(f"Failed to connect to Temporal: {e}")
            return False

async def create_persistence_workers(
    temporal_address: str = "localhost:7233",
) -> List[Worker]:
    """Create all persistence workers"""
    
    client = await Client.connect(temporal_address)
    config = PersistenceWorkerConfig(client)
    
    if not await config.validate_connection():
        raise RuntimeError("Failed to connect to Temporal")
    
    workers = []
    
    # Create workflow worker
    workflow_worker = await config.create_workflow_worker()
    if workflow_worker:
        workers.append(workflow_worker)
    
    # Note: TypeScript activity worker created separately
    
    return workers
```

### 4. Create Environment Configuration Template
Create `agent/core/persistence/.env.template`:

```bash
# Temporal Configuration
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TLS_CERT=
TEMPORAL_TLS_KEY=

# Persistence Configuration
PERSISTENCE_TASK_QUEUE=persistence-queue
PERSISTENCE_ACTIVITY_TASK_QUEUE=persistence-activities
PERSISTENCE_BATCH_SIZE=100
PERSISTENCE_MAX_SIGNALS_PER_RUN=5000

# Storage Configuration
BLOB_STORAGE_TYPE=azure
BLOB_CONTAINER=artifacts
AZURE_STORAGE_CONNECTION_STRING=
AWS_S3_BUCKET=
GCP_STORAGE_BUCKET=

# Database Configuration
DATABASE_URL=postgresql://user:password@localhost:5432/platform
DB_CONNECTION_POOL_SIZE=20
DB_CONNECTION_TIMEOUT=30

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_TTL_SECONDS=3600

# Feature Flags
ENABLE_LIFECYCLE_TRACKING=true
ENABLE_ENTITY_DETECTION=true
ENABLE_CHECKPOINTING=true
ENABLE_ARTIFACT_STORAGE=true
ENABLE_BATCHING=true
ENABLE_METRICS=true

# Monitoring
LOG_LEVEL=INFO
METRICS_ENDPOINT=http://localhost:9090/metrics
TRACE_ENDPOINT=http://localhost:14268/api/traces
```

## Acceptance Criteria

1. **Configuration Module**
   - [ ] PersistenceConfig class with all settings
   - [ ] Environment variable loading
   - [ ] Activity and workflow option generation
   - [ ] Validation methods

2. **Signal Definitions**
   - [ ] All signal types defined with proper typing
   - [ ] Serialization support
   - [ ] Timestamp handling
   - [ ] Metadata support

3. **Worker Configuration**
   - [ ] Workflow worker creation
   - [ ] Activity worker setup (TypeScript reference)
   - [ ] Interceptor integration
   - [ ] Connection validation

4. **Environment Setup**
   - [ ] Environment template with all variables
   - [ ] Default values for development
   - [ ] Production overrides supported

## Testing Requirements

1. **Configuration Tests**
   ```python
   def test_persistence_config_from_env():
       os.environ["PERSISTENCE_BATCH_SIZE"] = "200"
       config = PersistenceConfig.from_env()
       assert config.batch_size == 200
   
   def test_activity_options_generation():
       config = PersistenceConfig()
       options = config.to_activity_options()
       assert "retry_policy" in options
       assert options["start_to_close_timeout"].total_seconds() == 300
   
   def test_signal_serialization():
       signal = PersistEntitiesSignal(
           entities=[{"id": "1"}],
           entity_type="item",
           flow_execution_id="flow-1",
           tenant_id="tenant-1"
       )
       # Test serialization/deserialization
   ```

2. **Worker Tests**
   - Test worker creation with different configurations
   - Verify interceptor attachment
   - Test connection validation
   - Test graceful shutdown

3. **Integration Tests**
   - Test with real Temporal server
   - Verify task queue creation
   - Test signal handling
   - Verify continue-as-new thresholds

## Dependencies
- temporalio SDK for worker configuration
- python-dotenv for environment loading
- dataclasses for configuration objects

## Notes
- Consider using Pydantic for configuration validation
- Add configuration hot-reloading for long-running workers
- Implement configuration versioning for migrations
- Add circuit breaker for database connections
- Consider using HashiCorp Vault for secrets