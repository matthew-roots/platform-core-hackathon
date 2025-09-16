# Persistence Utilities

This module provides Python utility functions for artifact management and checkpoint creation that all workers can use to interact with the persistence layer seamlessly.

## Overview

The persistence utilities provide a simple, async-friendly interface for:
- Creating and storing artifacts in various storage backends (Azure, S3, local filesystem)
- Retrieving artifacts by URI
- Creating workflow checkpoints with state management
- Bulk operations for efficiency
- Integration with Temporal workflows for automatic database persistence

## Quick Start

```python
from core.persistence import (
    create_json_artifact,
    fetch_artifact_json,
    checkpoint,
    PersistenceHelper
)

# Simple artifact creation
data = {"key": "value", "timestamp": "2024-01-01T00:00:00Z"}
uri, artifact_id = await create_json_artifact(data)

# Retrieve the artifact
retrieved_data = await fetch_artifact_json(uri)

# Create a checkpoint
checkpoint_id = await checkpoint(
    run_id="workflow-run-123",
    state={"step": 3, "status": "processing"},
    artifact_ids=[artifact_id]
)
```

## Storage Backends

The utilities support multiple storage backends configured via environment variables:

### Local Filesystem (Default)
```bash
export ARTIFACT_STORAGE_TYPE=local
export LOCAL_STORAGE_PATH=/tmp/artifacts
```

### Azure Blob Storage
```bash
export ARTIFACT_STORAGE_TYPE=azure
export AZURE_STORAGE_ACCOUNT=mystorageaccount
export AZURE_STORAGE_KEY=mystoragekey
export AZURE_CONTAINER_NAME=artifacts
```

### AWS S3
```bash
export ARTIFACT_STORAGE_TYPE=s3
export AWS_BUCKET_NAME=my-artifacts-bucket
export AWS_REGION=us-east-1
```

## Core Functions

### Artifact Creation

```python
# JSON artifacts
uri, artifact_id = await create_json_artifact(
    data={"key": "value"},
    metadata={"source": "workflow", "version": "1.0"}
)

# Text artifacts
uri, artifact_id = await create_text_artifact(
    text="Log output or text content",
    metadata={"type": "log"}
)

# Binary artifacts
uri, artifact_id = await create_binary_artifact(
    data=b"binary content",
    content_type="image/png",
    metadata={"width": 1920, "height": 1080}
)

# Generic artifacts (auto-detects type)
uri, artifact_id = await create_artifact(
    data="any data type",
    content_type="text/plain",
    metadata={"custom": "metadata"}
)
```

### Artifact Retrieval

```python
# Retrieve as bytes
data = await fetch_artifact(uri)

# Retrieve and parse as JSON
json_data = await fetch_artifact_json(uri)

# Retrieve and decode as text
text_data = await fetch_artifact_text(uri)
```

### Bulk Operations

```python
# Create multiple artifacts efficiently
items = [
    ({"step": 1}, "application/json", {"step": "1"}),
    ({"step": 2}, "application/json", {"step": "2"}),
    ("log output", "text/plain", {"type": "log"})
]

results = await bulk_create_artifacts(items)
# Returns list of (uri, artifact_id) tuples
```

### Checkpoints

```python
# Create a checkpoint with state and linked artifacts
checkpoint_id = await checkpoint(
    run_id="workflow-run-123",
    state={
        "current_step": 3,
        "completed_steps": ["init", "validate", "process"],
        "progress": 0.75
    },
    artifact_ids=["artifact-1", "artifact-2"]
)
```

## Worker Integration

The `PersistenceHelper` class provides easy integration with Temporal workers:

### Basic Usage

```python
from core.persistence import PersistenceHelper, configure_persistence
from worker.client import get_temporal_client

# Configure global persistence
client = await get_temporal_client()
configure_persistence(client)

# Use the global helper
from core.persistence import persistence
uri, artifact_id = await persistence.create_json_artifact(data)
```

### Per-Worker Configuration

```python
# Create helper with specific client
helper = PersistenceHelper(temporal_client)

# Use helper methods
uri, artifact_id = await helper.create_json_artifact(data)
checkpoint_id = await helper.checkpoint(run_id, state)
```

### Context Manager

```python
from core.persistence import with_persistence

async with with_persistence(temporal_client) as p:
    uri, artifact_id = await p.create_json_artifact(data)
    checkpoint_id = await p.checkpoint(run_id, state)
```

## Integration with Temporal Workflows

When a Temporal client is provided, the utilities automatically signal the persistence workflow to create database records:

```python
from worker.client import get_temporal_client

client = await get_temporal_client()

# This will signal the persistence workflow for DB record creation
uri, artifact_id = await create_json_artifact(
    data,
    temporal_client=client
)
```

## Environment Configuration

```bash
# Storage backend selection
ARTIFACT_STORAGE_TYPE=local|azure|s3

# Local storage
LOCAL_STORAGE_PATH=/path/to/local/storage

# Azure Blob Storage
AZURE_STORAGE_ACCOUNT=accountname
AZURE_STORAGE_KEY=accountkey
AZURE_CONTAINER_NAME=container

# AWS S3
AWS_BUCKET_NAME=bucket-name
AWS_REGION=us-east-1

# Persistence workflow
PERSISTENCE_WORKFLOW_ID=persistence-workflow
```

## Dependencies

### Required (included in main dependencies)
- `aiofiles>=24.1.0` - For async file operations
- `temporalio>=1.15.0` - For Temporal integration

### Optional (install with `uv add --group storage`)
- `azure-storage-blob>=12.21.0` - For Azure Blob Storage
- `boto3>=1.35.0` - For AWS S3

## Error Handling

The utilities include comprehensive error handling:

- **Missing Dependencies**: Clear error messages when optional storage dependencies are missing
- **Storage Failures**: Proper exception handling with logging for storage operations
- **Temporal Signaling**: Failures to signal Temporal workflows are logged but don't fail the operation
- **URI Parsing**: Validation of storage URIs with helpful error messages

## Example Integration in Activities

```python
from temporalio import activity
from core.persistence import PersistenceHelper

@activity.defn
async def process_data_activity(input_data: dict) -> dict:
    # Get activity context and client
    info = activity.info()
    client = activity.get_temporal_client()
    
    # Create persistence helper
    persistence = PersistenceHelper(client)
    
    # Process data
    result = process_complex_data(input_data)
    
    # Store result as artifact
    uri, artifact_id = await persistence.create_json_artifact(
        result,
        metadata={
            "activity": info.activity_type,
            "workflow_id": info.workflow_id,
            "run_id": info.workflow_run_id
        }
    )
    
    # Create checkpoint if this is a long-running operation
    if info.heartbeat_details:
        checkpoint_id = await persistence.checkpoint(
            run_id=info.workflow_run_id,
            state={"processed": len(result), "status": "completed"},
            artifact_ids=[artifact_id]
        )
    
    return {
        "artifact_uri": uri,
        "artifact_id": artifact_id,
        "result_count": len(result)
    }
```

## Testing

The utilities include comprehensive test coverage. Run tests with:

```bash
python -m pytest tests/test_persistence_utils.py -v
```

## Performance Considerations

- **Bulk Operations**: Use `bulk_create_artifacts()` for creating multiple artifacts efficiently
- **Storage Backend**: Choose the appropriate backend for your deployment environment
- **Async Operations**: All operations are async and can be used in concurrent scenarios
- **Memory Usage**: Large artifacts are streamed rather than loaded entirely into memory

## Security

- **Access Control**: Configure storage backend credentials securely via environment variables
- **Data Integrity**: All artifacts include SHA-256 checksums for verification
- **Encryption**: Rely on storage backend encryption (Azure/S3 encryption at rest)
- **Network Security**: Use TLS for all network operations (Azure/S3)