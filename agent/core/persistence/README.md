# Temporal Persistence Configuration

This directory contains the Temporal persistence configuration implementation as specified in the requirements. The implementation includes comprehensive configuration for persistence workers and workflows with support for high-volume entity persistence.

## Key Components

### 1. Configuration Module (`config.py`)
- **PersistenceConfig**: Main configuration dataclass with all settings
- **TemporalConfig**: Temporal cluster connection settings
- **WorkflowConfig**: Workflow execution and timeout settings
- **BatchConfig**: Batch processing configuration
- **ActivityConfig**: Activity execution settings
- Environment variable loading via `from_env()` classmethod
- Global `persistence_config` instance

### 2. Signal and Query Definitions (`signals.py`)
- **EntityType**: Enum for supported entity types
- **LifecycleEvent**: Enum for lifecycle events
- **EntityData**: Data structure for entities to be persisted
- **PersistEntitiesSignal**: Signal for persisting detected entities
- **RecordLifecycleSignal**: Signal for lifecycle events
- **PersistenceStats**: Query response with workflow statistics

### 3. Worker Configuration (`worker_config.py`)
- **PersistenceWorkerConfig**: Class for configuring persistence workers
- `create_workflow_worker()`: Method for persistence workflow worker
- `create_activity_worker()`: Method for activity workers
- Connection validation and telemetry integration
- `create_persistence_workers()`: Helper function

### 4. Environment Configuration Template (`.env.template`)
Complete environment variable template with all configuration options for:
- Temporal configuration
- Persistence configuration
- Storage configuration (Azure, AWS, GCP)
- Database configuration
- Redis configuration
- Feature flags
- Monitoring settings

## Usage Examples

### Basic Configuration
```python
from agent.core.persistence.config import PersistenceConfig, persistence_config

# Use global config (loaded from environment)
config = persistence_config

# Or create custom config
custom_config = PersistenceConfig.from_env()
```

### Worker Setup
```python
from agent.core.persistence.worker_config import create_persistence_workers

# Create workers for persistence workflows and activities
worker_config = await create_persistence_workers(
    workflows=[PersistenceWorkflow],
    activities=[persist_entities_activity, record_lifecycle_activity]
)

# Start all workers
await worker_config.start_all_workers()
```

### Signals and Queries
```python
from agent.core.persistence.signals import (
    PersistEntitiesSignal,
    RecordLifecycleSignal,
    EntityData,
    EntityType
)

# Create entity data
entity = EntityData(
    entity_id="user-123",
    entity_type=EntityType.USER_DATA,
    data={"name": "John Doe", "email": "john@example.com"}
)

# Send persistence signal
signal = PersistEntitiesSignal(
    entities=[entity],
    source_workflow_id="workflow-456"
)
```

## Configuration Features

### Long-running Workflows
- Continue-as-new patterns with configurable thresholds
- Event count, entity count, and runtime limits
- Automatic workflow continuation

### High-volume Entity Persistence
- Configurable batch processing
- Parallel batch execution
- Buffer management and flush intervals

### Multi-worker Support
- Python and TypeScript worker configuration
- Separate or combined worker deployment
- Telemetry interceptor integration

### Environment-based Configuration
- Comprehensive environment variable support
- Development, testing, and production presets
- Cloud provider specific settings

## Environment Variables

Key environment variables (see `.env.template` for complete list):

```bash
# Temporal Connection
PERSISTENCE_TEMPORAL_URL=localhost:7233
PERSISTENCE_TEMPORAL_NAMESPACE=default
PERSISTENCE_TEMPORAL_TASK_QUEUE=persistence-task-queue

# Workflow Configuration
PERSISTENCE_WORKFLOW_MAX_EVENTS_PER_RUN=50000
PERSISTENCE_WORKFLOW_MAX_ENTITIES_PER_RUN=10000
PERSISTENCE_WORKFLOW_MAX_RUNTIME_HOURS=1

# Batch Processing
PERSISTENCE_BATCH_MAX_SIZE=1000
PERSISTENCE_BATCH_MIN_SIZE=10
PERSISTENCE_BATCH_TIMEOUT_SECONDS=30

# Activity Configuration
PERSISTENCE_ACTIVITY_START_TO_CLOSE_TIMEOUT_MINUTES=10
PERSISTENCE_ACTIVITY_MAX_CONCURRENT=100
```

## Integration with Existing Code

This persistence configuration is designed to integrate with the existing Temporal infrastructure while providing enhanced capabilities for high-volume entity persistence. The configuration can be used alongside the existing persistence interceptors and detection systems.

## Next Steps

1. Copy `.env.template` to `.env` and configure for your environment
2. Implement persistence workflows using the signal definitions
3. Create TypeScript activities for cross-language persistence operations
4. Set up monitoring and metrics collection
5. Configure storage backends (Azure, AWS, GCP, or local)
6. Implement backup and recovery procedures