# Python Utility Functions for Persistence

## Objective
Implement Python utility functions that all workers can use to interact with the persistence layer, including artifact management and checkpoint creation.

## Context
These utilities provide a simple interface for Python workers to create artifacts, fetch them, and create checkpoints without needing to understand the underlying persistence workflow.

## Implementation Requirements

### 1. Create Core Utility Functions
Create `agent/core/persistence/utils.py`:

```python
import os
import json
import hashlib
from typing import Any, Dict, Tuple, Optional, List, Union
from datetime import datetime
from uuid import uuid4
import asyncio
from dataclasses import dataclass
from enum import Enum
import aiofiles
import boto3
from botocore.exceptions import ClientError
from azure.storage.blob.aio import BlobServiceClient
from temporalio import client

# Configuration from environment
STORAGE_TYPE = os.getenv("ARTIFACT_STORAGE_TYPE", "azure")  # azure, s3, or local
AZURE_STORAGE_ACCOUNT = os.getenv("AZURE_STORAGE_ACCOUNT")
AZURE_STORAGE_KEY = os.getenv("AZURE_STORAGE_KEY")
AZURE_CONTAINER_NAME = os.getenv("AZURE_CONTAINER_NAME", "artifacts")
AWS_BUCKET_NAME = os.getenv("AWS_BUCKET_NAME", "artifacts")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
LOCAL_STORAGE_PATH = os.getenv("LOCAL_STORAGE_PATH", "/tmp/artifacts")
PERSISTENCE_WORKFLOW_ID = os.getenv("PERSISTENCE_WORKFLOW_ID", "persistence-workflow")

class StorageType(Enum):
    """Supported storage types for artifacts"""
    AZURE = "azure"
    S3 = "s3"
    LOCAL = "local"

@dataclass
class ArtifactMetadata:
    """Metadata for an artifact"""
    id: str
    uri: str
    storage_type: StorageType
    content_type: str
    size: int
    checksum: str
    created_at: datetime
    metadata: Dict[str, Any]

class ArtifactStorage:
    """Base class for artifact storage implementations"""
    
    async def upload(self, data: bytes, key: str, content_type: str = "application/octet-stream") -> str:
        """Upload data and return URI"""
        raise NotImplementedError
    
    async def download(self, uri: str) -> bytes:
        """Download data from URI"""
        raise NotImplementedError
    
    async def delete(self, uri: str) -> bool:
        """Delete artifact by URI"""
        raise NotImplementedError

class AzureStorage(ArtifactStorage):
    """Azure Blob Storage implementation"""
    
    def __init__(self):
        self.account_name = AZURE_STORAGE_ACCOUNT
        self.account_key = AZURE_STORAGE_KEY
        self.container_name = AZURE_CONTAINER_NAME
        self.client = None
    
    async def _get_client(self):
        """Get or create blob service client"""
        if not self.client:
            connection_string = f"DefaultEndpointsProtocol=https;AccountName={self.account_name};AccountKey={self.account_key};EndpointSuffix=core.windows.net"
            self.client = BlobServiceClient.from_connection_string(connection_string)
        return self.client
    
    async def upload(self, data: bytes, key: str, content_type: str = "application/octet-stream") -> str:
        """Upload to Azure Blob Storage"""
        client = await self._get_client()
        container_client = client.get_container_client(self.container_name)
        
        # Ensure container exists
        try:
            await container_client.create_container()
        except:
            pass  # Container already exists
        
        blob_client = container_client.get_blob_client(key)
        await blob_client.upload_blob(
            data,
            overwrite=True,
            content_settings={"content_type": content_type}
        )
        
        return f"azure://{self.container_name}/{key}"
    
    async def download(self, uri: str) -> bytes:
        """Download from Azure Blob Storage"""
        # Parse URI: azure://container/key
        parts = uri.replace("azure://", "").split("/", 1)
        container = parts[0]
        key = parts[1]
        
        client = await self._get_client()
        blob_client = client.get_blob_client(container, key)
        
        stream = await blob_client.download_blob()
        return await stream.readall()
    
    async def delete(self, uri: str) -> bool:
        """Delete from Azure Blob Storage"""
        parts = uri.replace("azure://", "").split("/", 1)
        container = parts[0]
        key = parts[1]
        
        client = await self._get_client()
        blob_client = client.get_blob_client(container, key)
        
        try:
            await blob_client.delete_blob()
            return True
        except:
            return False

class S3Storage(ArtifactStorage):
    """AWS S3 Storage implementation"""
    
    def __init__(self):
        self.bucket_name = AWS_BUCKET_NAME
        self.region = AWS_REGION
        self.client = boto3.client("s3", region_name=self.region)
    
    async def upload(self, data: bytes, key: str, content_type: str = "application/octet-stream") -> str:
        """Upload to S3"""
        try:
            self.client.put_object(
                Bucket=self.bucket_name,
                Key=key,
                Body=data,
                ContentType=content_type
            )
            return f"s3://{self.bucket_name}/{key}"
        except ClientError as e:
            raise Exception(f"Failed to upload to S3: {e}")
    
    async def download(self, uri: str) -> bytes:
        """Download from S3"""
        # Parse URI: s3://bucket/key
        parts = uri.replace("s3://", "").split("/", 1)
        bucket = parts[0]
        key = parts[1]
        
        try:
            response = self.client.get_object(Bucket=bucket, Key=key)
            return response["Body"].read()
        except ClientError as e:
            raise Exception(f"Failed to download from S3: {e}")
    
    async def delete(self, uri: str) -> bool:
        """Delete from S3"""
        parts = uri.replace("s3://", "").split("/", 1)
        bucket = parts[0]
        key = parts[1]
        
        try:
            self.client.delete_object(Bucket=bucket, Key=key)
            return True
        except:
            return False

class LocalStorage(ArtifactStorage):
    """Local filesystem storage implementation"""
    
    def __init__(self):
        self.base_path = LOCAL_STORAGE_PATH
        os.makedirs(self.base_path, exist_ok=True)
    
    async def upload(self, data: bytes, key: str, content_type: str = "application/octet-stream") -> str:
        """Save to local filesystem"""
        file_path = os.path.join(self.base_path, key)
        os.makedirs(os.path.dirname(file_path), exist_ok=True)
        
        async with aiofiles.open(file_path, "wb") as f:
            await f.write(data)
        
        # Store metadata
        metadata_path = f"{file_path}.metadata"
        async with aiofiles.open(metadata_path, "w") as f:
            await f.write(json.dumps({"content_type": content_type}))
        
        return f"file://{file_path}"
    
    async def download(self, uri: str) -> bytes:
        """Read from local filesystem"""
        file_path = uri.replace("file://", "")
        
        async with aiofiles.open(file_path, "rb") as f:
            return await f.read()
    
    async def delete(self, uri: str) -> bool:
        """Delete from local filesystem"""
        file_path = uri.replace("file://", "")
        
        try:
            os.remove(file_path)
            # Remove metadata if exists
            metadata_path = f"{file_path}.metadata"
            if os.path.exists(metadata_path):
                os.remove(metadata_path)
            return True
        except:
            return False

def get_storage_backend() -> ArtifactStorage:
    """Get the configured storage backend"""
    storage_type = StorageType(STORAGE_TYPE)
    
    if storage_type == StorageType.AZURE:
        return AzureStorage()
    elif storage_type == StorageType.S3:
        return S3Storage()
    else:
        return LocalStorage()

async def create_artifact(
    data: Union[bytes, str, Dict[str, Any]],
    content_type: str = "application/octet-stream",
    metadata: Optional[Dict[str, Any]] = None,
    temporal_client: Optional[client.Client] = None,
) -> Tuple[str, str]:
    """
    Create an artifact in blob storage and signal for database record creation.
    
    Args:
        data: The data to store (bytes, string, or dict/list for JSON)
        content_type: MIME type of the content
        metadata: Additional metadata to store with the artifact
        temporal_client: Optional Temporal client for signaling
    
    Returns:
        Tuple of (uri, artifact_id) where:
        - uri: The blob storage URI for direct access
        - artifact_id: The UUID for database reference
    """
    # Convert data to bytes
    if isinstance(data, str):
        data_bytes = data.encode("utf-8")
        if content_type == "application/octet-stream":
            content_type = "text/plain"
    elif isinstance(data, (dict, list)):
        data_bytes = json.dumps(data).encode("utf-8")
        if content_type == "application/octet-stream":
            content_type = "application/json"
    else:
        data_bytes = data
    
    # Generate artifact ID and key
    artifact_id = str(uuid4())
    timestamp = datetime.utcnow()
    key = f"{timestamp.strftime('%Y/%m/%d')}/{artifact_id}"
    
    # Calculate checksum
    checksum = hashlib.sha256(data_bytes).hexdigest()
    
    # Upload to storage
    storage = get_storage_backend()
    uri = await storage.upload(data_bytes, key, content_type)
    
    # Prepare artifact metadata
    artifact_metadata = ArtifactMetadata(
        id=artifact_id,
        uri=uri,
        storage_type=StorageType(STORAGE_TYPE),
        content_type=content_type,
        size=len(data_bytes),
        checksum=checksum,
        created_at=timestamp,
        metadata=metadata or {},
    )
    
    # Signal persistence workflow to create database record
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(PERSISTENCE_WORKFLOW_ID)
            await handle.signal("create_artifact", {
                "id": artifact_id,
                "uri": uri,
                "storage_type": STORAGE_TYPE,
                "content_type": content_type,
                "size": len(data_bytes),
                "checksum": checksum,
                "metadata": metadata or {},
                "created_at": timestamp.isoformat(),
            })
        except Exception as e:
            # Log but don't fail - artifact is still in storage
            import logging
            logging.warning(f"Failed to signal artifact creation: {e}")
    
    return uri, artifact_id

async def fetch_artifact(uri: str) -> bytes:
    """
    Fetch an artifact from blob storage by URI.
    
    Args:
        uri: The blob storage URI (e.g., "azure://container/key", "s3://bucket/key", "file://path")
    
    Returns:
        The artifact data as bytes
    """
    storage = get_storage_backend()
    return await storage.download(uri)

async def fetch_artifact_json(uri: str) -> Dict[str, Any]:
    """
    Fetch an artifact and parse as JSON.
    
    Args:
        uri: The blob storage URI
    
    Returns:
        The parsed JSON data
    """
    data = await fetch_artifact(uri)
    return json.loads(data.decode("utf-8"))

async def checkpoint(
    run_id: str,
    state: Dict[str, Any],
    artifact_ids: Optional[List[str]] = None,
    temporal_client: Optional[client.Client] = None,
) -> str:
    """
    Create a checkpoint for workflow state with optional artifact linking.
    
    Args:
        run_id: The workflow run ID
        state: The state to checkpoint (will be stored as JSON artifact)
        artifact_ids: Optional list of artifact IDs to link to this checkpoint
        temporal_client: Optional Temporal client for signaling
    
    Returns:
        The checkpoint ID
    """
    checkpoint_id = str(uuid4())
    timestamp = datetime.utcnow()
    
    # Create state artifact
    state_uri, state_artifact_id = await create_artifact(
        state,
        content_type="application/json",
        metadata={
            "checkpoint_id": checkpoint_id,
            "run_id": run_id,
            "type": "checkpoint_state",
        },
        temporal_client=None,  # Don't signal for the state artifact itself
    )
    
    # Prepare checkpoint data
    checkpoint_data = {
        "id": checkpoint_id,
        "run_id": run_id,
        "state_artifact_id": state_artifact_id,
        "state_uri": state_uri,
        "linked_artifact_ids": artifact_ids or [],
        "created_at": timestamp.isoformat(),
    }
    
    # Signal persistence workflow to create checkpoint record
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(PERSISTENCE_WORKFLOW_ID)
            await handle.signal("create_checkpoint", checkpoint_data)
        except Exception as e:
            # Log but don't fail - checkpoint artifact is still in storage
            import logging
            logging.warning(f"Failed to signal checkpoint creation: {e}")
    
    return checkpoint_id

async def bulk_create_artifacts(
    items: List[Tuple[Any, str, Optional[Dict[str, Any]]]],
    temporal_client: Optional[client.Client] = None,
) -> List[Tuple[str, str]]:
    """
    Create multiple artifacts efficiently.
    
    Args:
        items: List of (data, content_type, metadata) tuples
        temporal_client: Optional Temporal client for signaling
    
    Returns:
        List of (uri, artifact_id) tuples
    """
    tasks = [
        create_artifact(data, content_type, metadata, temporal_client)
        for data, content_type, metadata in items
    ]
    
    return await asyncio.gather(*tasks)

async def delete_artifact(uri: str) -> bool:
    """
    Delete an artifact from storage.
    
    Args:
        uri: The blob storage URI
    
    Returns:
        True if deleted successfully
    """
    storage = get_storage_backend()
    return await storage.delete(uri)

# Convenience functions for common artifact types
async def create_json_artifact(
    data: Dict[str, Any],
    metadata: Optional[Dict[str, Any]] = None,
    temporal_client: Optional[client.Client] = None,
) -> Tuple[str, str]:
    """Create a JSON artifact"""
    return await create_artifact(
        data,
        content_type="application/json",
        metadata=metadata,
        temporal_client=temporal_client,
    )

async def create_text_artifact(
    text: str,
    metadata: Optional[Dict[str, Any]] = None,
    temporal_client: Optional[client.Client] = None,
) -> Tuple[str, str]:
    """Create a text artifact"""
    return await create_artifact(
        text,
        content_type="text/plain",
        metadata=metadata,
        temporal_client=temporal_client,
    )

async def create_binary_artifact(
    data: bytes,
    content_type: str = "application/octet-stream",
    metadata: Optional[Dict[str, Any]] = None,
    temporal_client: Optional[client.Client] = None,
) -> Tuple[str, str]:
    """Create a binary artifact"""
    return await create_artifact(
        data,
        content_type=content_type,
        metadata=metadata,
        temporal_client=temporal_client,
    )
```

### 2. Create Worker Integration Helper
Create `agent/core/persistence/worker_utils.py`:

```python
from typing import Optional
from temporalio import client
from .utils import create_artifact, fetch_artifact, checkpoint

class PersistenceHelper:
    """Helper class for workers to interact with persistence layer"""
    
    def __init__(self, temporal_client: Optional[client.Client] = None):
        self.temporal_client = temporal_client
    
    async def create_artifact(self, *args, **kwargs):
        """Create artifact with worker's Temporal client"""
        kwargs["temporal_client"] = self.temporal_client
        return await create_artifact(*args, **kwargs)
    
    async def fetch_artifact(self, uri: str):
        """Fetch artifact by URI"""
        return await fetch_artifact(uri)
    
    async def checkpoint(self, *args, **kwargs):
        """Create checkpoint with worker's Temporal client"""
        kwargs["temporal_client"] = self.temporal_client
        return await checkpoint(*args, **kwargs)

# Global instance for easy import
persistence = PersistenceHelper()

def configure_persistence(temporal_client: client.Client):
    """Configure global persistence helper with Temporal client"""
    global persistence
    persistence.temporal_client = temporal_client
```

## Acceptance Criteria

1. **Artifact Management**
   - [ ] Creates artifacts in configured storage backend
   - [ ] Supports Azure, S3, and local storage
   - [ ] Returns both URI and artifact ID
   - [ ] Signals persistence workflow for DB record
   - [ ] Handles multiple data types (bytes, string, JSON)

2. **Artifact Retrieval**
   - [ ] Fetches artifacts by URI
   - [ ] Supports all storage backends
   - [ ] Provides JSON parsing helper
   - [ ] Handles errors gracefully

3. **Checkpoint Creation**
   - [ ] Creates checkpoint with state artifact
   - [ ] Links related artifacts
   - [ ] Signals persistence workflow
   - [ ] Returns checkpoint ID

4. **Worker Integration**
   - [ ] Easy integration with existing workers
   - [ ] Configurable Temporal client
   - [ ] Thread-safe operations
   - [ ] Async/await support

## Testing Requirements

1. **Unit Tests**
   ```python
   async def test_create_artifact():
       """Test artifact creation across storage backends"""
       data = {"test": "data"}
       uri, artifact_id = await create_artifact(data)
       assert uri.startswith(("azure://", "s3://", "file://"))
       assert artifact_id  # Valid UUID
   
   async def test_fetch_artifact():
       """Test artifact retrieval"""
       data = b"test data"
       uri, _ = await create_artifact(data)
       retrieved = await fetch_artifact(uri)
       assert retrieved == data
   
   async def test_checkpoint():
       """Test checkpoint creation"""
       state = {"step": 1, "status": "running"}
       checkpoint_id = await checkpoint("run-123", state)
       assert checkpoint_id  # Valid UUID
   ```

2. **Integration Tests**
   - Test with real storage backends
   - Verify Temporal signal sending
   - Test bulk operations
   - Test error scenarios

3. **Storage Backend Tests**
   - Test Azure Blob Storage operations
   - Test S3 operations
   - Test local filesystem operations
   - Test failover scenarios

## Dependencies
- aiofiles for async file operations
- boto3 for AWS S3
- azure-storage-blob for Azure
- temporalio for signal sending

## Notes
- Storage backend selected via environment variable
- All operations are async for performance
- Artifacts organized by date in storage
- Checksums ensure data integrity