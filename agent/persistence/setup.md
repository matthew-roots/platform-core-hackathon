# Persistence Activities Setup

## Required Dependencies

The persistence activities are TypeScript-based and have their own package.json with the required dependencies:

- `@prisma/client` - Database ORM client
- `@temporalio/worker` - Temporal worker library
- `@temporalio/client` - Temporal client library  
- `ioredis` - Redis client for caching

## Installation

Install TypeScript dependencies for the persistence activities:
```bash
cd agent/persistence
npm install
```

For the Python side, no additional dependencies are needed beyond what's already in the agent setup.

## Environment Variables

Add these environment variables to your `.env` file:

```env
# Redis Configuration (optional)
REDIS_URL=redis://localhost:6379
REDIS_TTL=3600

# Temporal Configuration
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=persistence-activities

# Worker Configuration
MAX_CONCURRENT_ACTIVITIES=100
MAX_CONCURRENT_WORKFLOWS=50
BATCH_SIZE=100
ENABLE_LOGGING=true
AUTO_START_WORKER=true
```

## Database Migration

Ensure the Prisma schema includes the workflow models. The Prisma client should be available from the main project setup. If needed, generate the client:

```bash
cd services  # or wherever your Prisma schema is located
npx prisma generate
```

## Starting the Worker

### Standalone Worker (Recommended)
Run the worker as a standalone process:

```bash
cd agent/persistence
npm start
# or for development with auto-reload:
npm run dev
```

### Programmatic Control
You can also control the worker programmatically using the exported functions:

```typescript
import { PersistenceWorkerManager } from './worker';

const manager = new PersistenceWorkerManager();
await manager.start();
```

## Health Checks

You can check the health of the persistence activities using the built-in health check activity:

```typescript
import { healthCheck } from './activities';

const health = await healthCheck();
console.log(health); // { status: 'healthy', timestamp: '...' }
```

## Usage in Python Workflows

The persistence activities can be called from Python Temporal workflows:

```python
from temporalio import workflow
from temporalio.client import Client

# In your workflow
async def my_workflow():
    # Record flow execution start
    await workflow.execute_activity(
        "recordFlowExecutionStart",
        {
            "id": "flow-123",
            "tenantId": "tenant-456",
            "flowId": "my-flow",
            "status": "running",
            "input": {"key": "value"}
        },
        task_queue="persistence-activities"
    )
    
    # Persist items
    result = await workflow.execute_activity(
        "persistItems",
        [{
            "tenantId": "tenant-456",
            "flowExecutionId": "flow-123",
            "type": "invoice",
            "data": {"amount": 1000}
        }],
        task_queue="persistence-activities"
    )
```

## Troubleshooting

### Worker Won't Start
1. Check Temporal server is running: `temporal server start-dev`
2. Verify database connection
3. Check logs for specific error messages

### Activities Failing
1. Check database connectivity
2. Verify Prisma schema is up to date
3. Check Redis connectivity (if configured)

### Performance Issues
1. Adjust `MAX_CONCURRENT_ACTIVITIES` based on your system
2. Tune `BATCH_SIZE` for bulk operations
3. Monitor database connection pool