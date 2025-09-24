"""
Worker integration utilities for persistence.

This module provides helper classes for workers to interact with the persistence layer
seamlessly, including automatic configuration with Temporal clients.
"""

import logging
from typing import Optional, Any, Dict, Tuple, List, Union

from temporalio import client

from .utils import (
    create_artifact,
    fetch_artifact,
    fetch_artifact_json,
    checkpoint,
    bulk_create_artifacts,
    delete_artifact,
    create_json_artifact,
    create_text_artifact,
    create_binary_artifact,
)

# Configure logging
logger = logging.getLogger(__name__)


class PersistenceHelper:
    """Helper class for workers to interact with persistence layer"""
    
    def __init__(self, temporal_client: Optional[client.Client] = None):
        """
        Initialize the persistence helper.
        
        Args:
            temporal_client: Optional Temporal client for signaling persistence workflow
        """
        self.temporal_client = temporal_client
        logger.debug(f"PersistenceHelper initialized with client: {temporal_client is not None}")
    
    async def create_artifact(
        self,
        data: Union[bytes, str, Dict[str, Any]],
        content_type: str = "application/octet-stream",
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Tuple[str, str]:
        """
        Create artifact with worker's Temporal client.
        
        Args:
            data: The data to store
            content_type: MIME type of the content
            metadata: Additional metadata to store with the artifact
        
        Returns:
            Tuple of (uri, artifact_id)
        """
        return await create_artifact(
            data=data,
            content_type=content_type,
            metadata=metadata,
            temporal_client=self.temporal_client,
        )
    
    async def fetch_artifact(self, uri: str) -> bytes:
        """
        Fetch artifact by URI.
        
        Args:
            uri: The blob storage URI
        
        Returns:
            The artifact data as bytes
        """
        return await fetch_artifact(uri)
    
    async def fetch_artifact_json(self, uri: str) -> Dict[str, Any]:
        """
        Fetch artifact and parse as JSON.
        
        Args:
            uri: The blob storage URI
        
        Returns:
            The parsed JSON data
        """
        return await fetch_artifact_json(uri)
    
    async def fetch_artifact_text(self, uri: str) -> str:
        """
        Fetch artifact and decode as text.
        
        Args:
            uri: The blob storage URI
        
        Returns:
            The decoded text data
        """
        data = await fetch_artifact(uri)
        return data.decode("utf-8")
    
    async def checkpoint(
        self,
        run_id: str,
        state: Dict[str, Any],
        artifact_ids: Optional[List[str]] = None,
    ) -> str:
        """
        Create checkpoint with worker's Temporal client.
        
        Args:
            run_id: The workflow run ID
            state: The state to checkpoint
            artifact_ids: Optional list of artifact IDs to link to this checkpoint
        
        Returns:
            The checkpoint ID
        """
        return await checkpoint(
            run_id=run_id,
            state=state,
            artifact_ids=artifact_ids,
            temporal_client=self.temporal_client,
        )
    
    async def bulk_create_artifacts(
        self,
        items: List[Tuple[Any, str, Optional[Dict[str, Any]]]],
    ) -> List[Tuple[str, str]]:
        """
        Create multiple artifacts efficiently.
        
        Args:
            items: List of (data, content_type, metadata) tuples
        
        Returns:
            List of (uri, artifact_id) tuples
        """
        return await bulk_create_artifacts(
            items=items,
            temporal_client=self.temporal_client,
        )
    
    async def delete_artifact(self, uri: str) -> bool:
        """
        Delete an artifact from storage.
        
        Args:
            uri: The blob storage URI
        
        Returns:
            True if deleted successfully
        """
        return await delete_artifact(uri)
    
    # Convenience methods for common artifact types
    async def create_json_artifact(
        self,
        data: Dict[str, Any],
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Tuple[str, str]:
        """Create a JSON artifact"""
        return await create_json_artifact(
            data=data,
            metadata=metadata,
            temporal_client=self.temporal_client,
        )
    
    async def create_text_artifact(
        self,
        text: str,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Tuple[str, str]:
        """Create a text artifact"""
        return await create_text_artifact(
            text=text,
            metadata=metadata,
            temporal_client=self.temporal_client,
        )
    
    async def create_binary_artifact(
        self,
        data: bytes,
        content_type: str = "application/octet-stream",
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Tuple[str, str]:
        """Create a binary artifact"""
        return await create_binary_artifact(
            data=data,
            content_type=content_type,
            metadata=metadata,
            temporal_client=self.temporal_client,
        )
    
    def set_temporal_client(self, temporal_client: client.Client) -> None:
        """
        Update the Temporal client for this helper instance.
        
        Args:
            temporal_client: New Temporal client instance
        """
        self.temporal_client = temporal_client
        logger.debug("Updated Temporal client for PersistenceHelper")


# Global instance for easy import and usage
persistence = PersistenceHelper()


def configure_persistence(temporal_client: client.Client) -> None:
    """
    Configure global persistence helper with Temporal client.
    
    Args:
        temporal_client: Temporal client instance to use for persistence operations
    """
    global persistence
    persistence.set_temporal_client(temporal_client)
    logger.info("Global persistence helper configured with Temporal client")


def get_persistence_helper(temporal_client: Optional[client.Client] = None) -> PersistenceHelper:
    """
    Get a persistence helper instance, optionally with a specific Temporal client.
    
    Args:
        temporal_client: Optional Temporal client. If None, uses the global instance.
    
    Returns:
        PersistenceHelper instance
    """
    if temporal_client:
        return PersistenceHelper(temporal_client)
    return persistence


# Context manager for temporary persistence configuration
class PersistenceContext:
    """Context manager for temporary persistence configuration"""
    
    def __init__(self, temporal_client: client.Client):
        """
        Initialize the context manager.
        
        Args:
            temporal_client: Temporal client to use within this context
        """
        self.temporal_client = temporal_client
        self.helper = PersistenceHelper(temporal_client)
        self._original_client = None
    
    async def __aenter__(self) -> PersistenceHelper:
        """Enter the context and return a configured persistence helper"""
        self._original_client = persistence.temporal_client
        return self.helper
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        """Exit the context and restore original configuration"""
        # Restore original configuration if needed
        if self._original_client != persistence.temporal_client:
            persistence.set_temporal_client(self._original_client)


def with_persistence(temporal_client: client.Client) -> PersistenceContext:
    """
    Create a persistence context with a specific Temporal client.
    
    Args:
        temporal_client: Temporal client to use within the context
    
    Returns:
        PersistenceContext for use in async with statements
    
    Example:
        async with with_persistence(my_client) as p:
            uri, artifact_id = await p.create_json_artifact({"key": "value"})
    """
    return PersistenceContext(temporal_client)