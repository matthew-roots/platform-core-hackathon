"""
Temporal persistence utility functions.

This module provides utility functions for artifact management and checkpoint creation
that all workers can use to interact with the persistence layer seamlessly.
"""

import os
import json
import hashlib
import logging
from typing import Any, Dict, Tuple, Optional, List, Union
from datetime import datetime, timezone
from uuid import uuid4
import asyncio
from dataclasses import dataclass
from enum import Enum

# Import for Azure storage backend
from azure.storage.blob.aio import BlobServiceClient
from temporalio import client

# Configure logging
logger = logging.getLogger(__name__)

# Configuration from environment
PERSISTENCE_WORKFLOW_ID = os.getenv("PERSISTENCE_WORKFLOW_ID", "persistence-workflow")


@dataclass
class ArtifactMetadata:
    """Metadata for an artifact"""
    id: str
    uri: str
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
        self.account_name = os.getenv("AZURE_STORAGE_ACCOUNT")
        self.account_key = os.getenv("AZURE_STORAGE_KEY")
        self.container_name = os.getenv("AZURE_CONTAINER_NAME", "artifacts")
        self.client = None
        
        if not self.account_name or not self.account_key:
            raise ValueError(
                "Azure storage requires AZURE_STORAGE_ACCOUNT and AZURE_STORAGE_KEY environment variables"
            )
    
    async def _get_client(self):
        """Get or create blob service client"""
        if not self.client:
            connection_string = (
                f"DefaultEndpointsProtocol=https;"
                f"AccountName={self.account_name};"
                f"AccountKey={self.account_key};"
                f"EndpointSuffix=core.windows.net"
            )
            self.client = BlobServiceClient.from_connection_string(connection_string)
        return self.client
    
    async def upload(self, data: bytes, key: str, content_type: str = "application/octet-stream") -> str:
        """Upload to Azure Blob Storage"""
        try:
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
        except Exception as e:
            logger.error(f"Failed to upload to Azure Blob Storage: {e}")
            raise
    
    async def download(self, uri: str) -> bytes:
        """Download from Azure Blob Storage"""
        try:
            # Parse URI: azure://container/key
            parts = uri.replace("azure://", "").split("/", 1)
            if len(parts) != 2:
                raise ValueError(f"Invalid Azure URI format: {uri}")
            
            container = parts[0]
            key = parts[1]
            
            client = await self._get_client()
            blob_client = client.get_blob_client(container, key)
            
            stream = await blob_client.download_blob()
            return await stream.readall()
        except Exception as e:
            logger.error(f"Failed to download from Azure Blob Storage: {e}")
            raise
    
    async def delete(self, uri: str) -> bool:
        """Delete from Azure Blob Storage"""
        try:
            parts = uri.replace("azure://", "").split("/", 1)
            if len(parts) != 2:
                return False
            
            container = parts[0]
            key = parts[1]
            
            client = await self._get_client()
            blob_client = client.get_blob_client(container, key)
            
            await blob_client.delete_blob()
            return True
        except Exception as e:
            logger.warning(f"Failed to delete from Azure Blob Storage: {e}")
            return False


def get_storage_backend() -> ArtifactStorage:
    """Get the Azure storage backend"""
    return AzureStorage()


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
    timestamp = datetime.now(timezone.utc)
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
        content_type=content_type,
        size=len(data_bytes),
        checksum=checksum,
        created_at=timestamp,
        metadata=metadata or {},
    )
    
    # Signal persistence workflow to create database record
    if temporal_client:
        try:
            handle = await temporal_client.get_workflow_handle(PERSISTENCE_WORKFLOW_ID)
            await handle.signal("create_artifact", {
                "id": artifact_id,
                "uri": uri,
                "storage_type": "azure",
                "content_type": content_type,
                "size": len(data_bytes),
                "checksum": checksum,
                "metadata": metadata or {},
                "created_at": timestamp.isoformat(),
            })
        except Exception as e:
            # Log but don't fail - artifact is still in storage
            logger.warning(f"Failed to signal artifact creation: {e}")
    
    return uri, artifact_id


async def fetch_artifact(uri: str) -> bytes:
    """
    Fetch an artifact from blob storage by URI.
    
    Args:
        uri: The blob storage URI (e.g., "azure://container/key")
    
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
    timestamp = datetime.now(timezone.utc)
    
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
            handle = await temporal_client.get_workflow_handle(PERSISTENCE_WORKFLOW_ID)
            await handle.signal("create_checkpoint", checkpoint_data)
        except Exception as e:
            # Log but don't fail - checkpoint artifact is still in storage
            logger.warning(f"Failed to signal checkpoint creation: {e}")
    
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