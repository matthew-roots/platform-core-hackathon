# Persistence Layer Usage Guide

## Quick Start - The "Automagic" Way

The persistence layer works automatically by adding a single interceptor to your worker. No code changes needed in your workflows!

### Step 1: Add the Interceptor to Your Worker

```python
from temporalio.worker import Worker
from temporalio.client import Client
from agent.core.interceptors.persistence import PersistenceInterceptor

# Your existing worker setup
client = await Client.connect("localhost:7233")

# Just add the persistence interceptor!
worker = Worker(
    client,
    task_queue="your-queue",
    workflows=[YourWorkflow],
    activities=[your_activities],
    interceptors=[
        PersistenceInterceptor(client),  # ← That's it! 🎉
    ]
)

await worker.run()
```

### Step 2: Return Data with the Right Keys

Any workflow or activity that returns data with `items`, `documents`, or `fields` will be automatically persisted:

```python
@workflow.defn
class YourWorkflow:
    @workflow.run
    async def run(self, input):
        # Do your normal work...
        
        # Return data with entities - they'll be auto-detected!
        return {
            "items": [
                {
                    "id": "item-123",
                    "type": "invoice",
                    "documents": [  # Nested documents - auto-detected!
                        {
                            "id": "doc-456",
                            "content": "...",
                            "fields": [  # Nested fields - auto-detected!
                                {"key": "amount", "value": "100.00"}
                            ]
                        }
                    ],
                    "fields": [  # Fields in items - auto-detected!
                        {"key": "status", "value": "processed"}
                    ]
                }
            ],
            "documents": [  # Top-level documents - auto-detected!
                {"id": "doc-789", "type": "summary"}
            ],
            "fields": [  # Top-level fields - auto-detected!
                {"key": "batch_id", "value": "batch-001"}
            ],
            "other_data": "This is preserved but not persisted as an entity"
        }
```

## What Happens Automatically

When you add the `PersistenceInterceptor`:

### 1. **Entity Detection**
- Detects `items`, `documents`, and `fields` at the correct nesting levels
- Maintains parent-child relationships automatically
- Ignores these keys if they appear at incorrect nesting levels

### 2. **Lifecycle Tracking**
- Records workflow start, completion, and failures to `flow_execution` table
- Records activity/step executions to `step_execution` table
- Tracks timing, status, retry attempts automatically

### 3. **Persistence**
- Sends detected entities to the persistence workflow
- Batches operations for efficiency
- Handles all database operations via TypeScript activities

## Entity Detection Rules

The interceptor looks for entities at specific nesting levels:

```python
{
    # ✅ TOP-LEVEL - Detected
    "items": [...],      # Detected as items
    "documents": [...],  # Detected as documents
    "fields": [...],     # Detected as fields
    
    "items": [
        {
            # ✅ NESTED IN ITEMS - Detected
            "documents": [...],  # Detected with parent relationship
            "fields": [...],     # Detected with parent relationship
            
            "nested_data": {
                # ❌ TOO DEEP - Ignored
                "items": [...],      # NOT detected
                "documents": [...],  # NOT detected
            }
        }
    ],
    
    "documents": [
        {
            # ✅ NESTED IN DOCUMENTS - Detected
            "fields": [...],  # Detected with parent relationship
        }
    ],
    
    "metadata": {
        # ❌ WRONG LEVEL - Ignored
        "items": [...],      # NOT detected
        "documents": [...],  # NOT detected
        "fields": [...],     # NOT detected
    }
}
```

## Configuration Options

```python
PersistenceInterceptor(
    temporal_client=client,
    persistence_workflow_id="persistence-workflow",  # Custom workflow ID
    enable_entity_detection=True,    # Toggle entity detection
    enable_lifecycle_tracking=True,  # Toggle lifecycle tracking
)
```

## Testing Your Integration

### 1. Run the Detection Test
```bash
cd agent
python3 test_detection_only.py
```

### 2. Run the Full Demo (requires Temporal)
```bash
# Start Temporal first
temporal server start-dev

# In another terminal
cd agent
python3 test_persistence_demo.py
```

## Advanced Usage

### Using Artifact Storage

The persistence layer includes utilities for blob storage:

```python
from agent.core.persistence.utils import create_artifact, fetch_artifact, checkpoint

# Store any data as an artifact
uri, artifact_id = await create_artifact(
    data={"large": "dataset"},
    content_type="application/json",
    temporal_client=client
)

# Fetch it back
data = await fetch_artifact(uri)

# Create checkpoints
checkpoint_id = await checkpoint(
    run_id="workflow-123",
    state={"current_step": 5},
    artifact_ids=[artifact_id],
    temporal_client=client
)
```

### Querying Persisted Data

Use the Encore API endpoints to retrieve data:

```typescript
// Get item with relations
GET /api/items/:id

// Get workflow executions
GET /api/workflows/:id/executions

// Search entities
GET /api/entities/search?q=invoice
```

## Architecture Overview

```
Your Workflow
     ↓
PersistenceInterceptor (detects entities & lifecycle)
     ↓
Signals → Persistence Workflow (Python)
     ↓
TypeScript Activities → Prisma → PostgreSQL
```

## No Code Changes Required!

The beauty of this system is that you don't need to modify your existing workflows. Just add the interceptor and any data with the right structure will be automatically persisted.

## Troubleshooting

1. **Entities not being detected?**
   - Check that keys are at the correct nesting level
   - Ensure data is returned as a dictionary
   - Verify interceptor is added to worker

2. **Persistence workflow not running?**
   - Start it separately or let the interceptor auto-start it
   - Check the workflow ID matches configuration

3. **Database operations failing?**
   - Ensure TypeScript worker is running
   - Check Prisma migrations are applied
   - Verify database connection