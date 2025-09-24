"""
Tests for persistence utility functions.
"""

import os
import tempfile
import pytest
import json
from unittest.mock import AsyncMock, patch, MagicMock
from datetime import datetime, timezone

from core.persistence.utils import (
    AzureStorage,
    get_storage_backend,
    create_artifact,
    fetch_artifact,
    fetch_artifact_json,
    checkpoint,
    delete_artifact,
    create_json_artifact,
    create_text_artifact,
    create_binary_artifact,
    ArtifactMetadata,
)
from core.persistence.worker_utils import (
    PersistenceHelper,
    configure_persistence,
    get_persistence_helper,
    with_persistence,
)


class TestAzureStorage:
    """Test Azure storage functionality"""
    
    @pytest.mark.asyncio
    async def test_azure_storage_requires_credentials(self):
        """Test that Azure storage requires credentials"""
        with patch.dict(os.environ, {
            "AZURE_STORAGE_ACCOUNT": "",
            "AZURE_STORAGE_KEY": ""
        }, clear=True):
            with pytest.raises(ValueError, match="Azure storage requires"):
                AzureStorage()
    
    @pytest.mark.asyncio
    async def test_azure_storage_with_credentials(self):
        """Test Azure storage initialization with credentials"""
        with patch.dict(os.environ, {
            "AZURE_STORAGE_ACCOUNT": "testaccount",
            "AZURE_STORAGE_KEY": "testkey"
        }):
            storage = AzureStorage()
            assert storage.account_name == "testaccount"
            assert storage.account_key == "testkey"
            assert storage.container_name == "artifacts"


class TestArtifactUtils:
    """Test artifact utility functions"""
    
    @pytest.fixture
    def mock_azure_storage(self):
        """Mock Azure storage for testing"""
        with patch.dict(os.environ, {
            "AZURE_STORAGE_ACCOUNT": "testaccount",
            "AZURE_STORAGE_KEY": "testkey"
        }):
            with patch("core.persistence.utils.BlobServiceClient") as mock_client:
                # Mock the blob operations
                mock_blob = AsyncMock()
                mock_blob.upload_blob = AsyncMock()
                mock_blob.download_blob = AsyncMock()
                mock_blob.delete_blob = AsyncMock()
                
                # Mock download stream
                mock_stream = AsyncMock()
                mock_stream.readall = AsyncMock()
                mock_blob.download_blob.return_value = mock_stream
                
                # Mock container and client
                mock_container = AsyncMock()
                mock_container.get_blob_client = MagicMock(return_value=mock_blob)
                mock_container.create_container = AsyncMock()
                
                mock_service = MagicMock()
                mock_service.get_container_client = MagicMock(return_value=mock_container)
                mock_service.get_blob_client = MagicMock(return_value=mock_blob)
                mock_service.get_blob_client = MagicMock(return_value=mock_blob)
                
                mock_client.from_connection_string.return_value = mock_service
                
                yield mock_blob, mock_stream
    
    @pytest.mark.asyncio
    async def test_create_and_fetch_json_artifact(self, mock_azure_storage):
        """Test creating and fetching a JSON artifact"""
        mock_blob, mock_stream = mock_azure_storage
        
        # Test data
        data = {"test": "data", "number": 42}
        
        # Create artifact
        uri, artifact_id = await create_json_artifact(data)
        
        # Verify the artifact was created
        assert uri.startswith("azure://")
        assert artifact_id
        
        # Mock the download response
        mock_stream.readall.return_value = json.dumps(data).encode("utf-8")
        
        # Fetch and verify
        retrieved_data = await fetch_artifact_json(uri)
        assert retrieved_data == data
    
    @pytest.mark.asyncio
    async def test_create_and_fetch_text_artifact(self, mock_azure_storage):
        """Test creating and fetching a text artifact"""
        mock_blob, mock_stream = mock_azure_storage
        
        text = "This is test text"
        
        uri, artifact_id = await create_text_artifact(text)
        
        assert uri.startswith("azure://")
        assert artifact_id
        
        # Mock the download response
        mock_stream.readall.return_value = text.encode("utf-8")
        
        retrieved = await fetch_artifact(uri)
        assert retrieved.decode("utf-8") == text
    
    @pytest.mark.asyncio
    async def test_create_and_fetch_binary_artifact(self, mock_azure_storage):
        """Test creating and fetching a binary artifact"""
        mock_blob, mock_stream = mock_azure_storage
        
        data = b"Binary test data \x00\x01\x02"
        
        uri, artifact_id = await create_binary_artifact(data)
        
        assert uri.startswith("azure://")
        assert artifact_id
        
        # Mock the download response
        mock_stream.readall.return_value = data
        
        retrieved = await fetch_artifact(uri)
        assert retrieved == data
    
    @pytest.mark.asyncio
    async def test_create_artifact_with_metadata(self, mock_azure_storage):
        """Test creating artifact with custom metadata"""
        mock_blob, mock_stream = mock_azure_storage
        
        data = {"test": "data"}
        metadata = {"source": "test", "version": "1.0"}
        
        uri, artifact_id = await create_artifact(
            data,
            metadata=metadata
        )
        
        assert uri.startswith("azure://")
        assert artifact_id
    
    @pytest.mark.asyncio
    async def test_checkpoint_creation(self, mock_azure_storage):
        """Test checkpoint creation"""
        mock_blob, mock_stream = mock_azure_storage
        
        run_id = "test-run-123"
        state = {"step": 1, "status": "running"}
        artifact_ids = ["artifact-1", "artifact-2"]
        
        checkpoint_id = await checkpoint(
            run_id,
            state,
            artifact_ids=artifact_ids
        )
        
        assert checkpoint_id
        # Checkpoint creates a state artifact, so upload should be called
        mock_blob.upload_blob.assert_called()
    
    @pytest.mark.asyncio
    async def test_create_artifact_with_temporal_client(self, mock_azure_storage):
        """Test creating artifact with Temporal client signaling"""
        mock_blob, mock_stream = mock_azure_storage
        
        mock_client = AsyncMock()
        mock_handle = AsyncMock()
        # Make get_workflow_handle return an awaitable that returns mock_handle
        mock_client.get_workflow_handle = AsyncMock(return_value=mock_handle)
        
        data = {"test": "data"}
        
        uri, artifact_id = await create_artifact(
            data,
            temporal_client=mock_client
        )
        
        # Verify the artifact was created
        assert uri.startswith("azure://")
        assert artifact_id
        
        # Verify signaling was attempted
        mock_client.get_workflow_handle.assert_called_once()
        mock_handle.signal.assert_called_once()


class TestPersistenceHelper:
    """Test the PersistenceHelper class"""
    
    @pytest.fixture
    def mock_azure_storage(self):
        """Mock Azure storage for testing"""
        with patch.dict(os.environ, {
            "AZURE_STORAGE_ACCOUNT": "testaccount",
            "AZURE_STORAGE_KEY": "testkey"
        }):
            with patch("core.persistence.utils.BlobServiceClient") as mock_client:
                # Mock the blob operations
                mock_blob = AsyncMock()
                mock_blob.upload_blob = AsyncMock()
                mock_blob.download_blob = AsyncMock()
                
                # Mock download stream
                mock_stream = AsyncMock()
                mock_stream.readall = AsyncMock()
                mock_blob.download_blob.return_value = mock_stream
                
                # Mock container and client
                mock_container = AsyncMock()
                mock_container.get_blob_client = MagicMock(return_value=mock_blob)
                mock_container.create_container = AsyncMock()
                
                mock_service = MagicMock()
                mock_service.get_container_client = MagicMock(return_value=mock_container)
                mock_service.get_blob_client = MagicMock(return_value=mock_blob)
                
                mock_client.from_connection_string.return_value = mock_service
                
                yield mock_blob, mock_stream
    
    @pytest.mark.asyncio
    async def test_persistence_helper_without_client(self, mock_azure_storage):
        """Test PersistenceHelper without Temporal client"""
        mock_blob, mock_stream = mock_azure_storage
        
        helper = PersistenceHelper()
        
        # Test without client (no signaling should occur)
        data = {"test": "data"}
        uri, artifact_id = await helper.create_json_artifact(data)
        
        assert uri.startswith("azure://")
        assert artifact_id
        
        # Mock the download response
        mock_stream.readall.return_value = json.dumps(data).encode("utf-8")
        
        retrieved_data = await helper.fetch_artifact_json(uri)
        assert retrieved_data == data
    
    @pytest.mark.asyncio
    async def test_persistence_helper_with_client(self, mock_azure_storage):
        """Test PersistenceHelper with Temporal client"""
        mock_blob, mock_stream = mock_azure_storage
        
        mock_client = AsyncMock()
        mock_handle = AsyncMock()
        # Make get_workflow_handle return an awaitable that returns mock_handle
        mock_client.get_workflow_handle = AsyncMock(return_value=mock_handle)
        
        helper = PersistenceHelper(mock_client)
        
        data = {"test": "helper"}
        uri, artifact_id = await helper.create_json_artifact(data)
        
        # Verify signaling was attempted
        mock_client.get_workflow_handle.assert_called_once()
        mock_handle.signal.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_configure_global_persistence(self, mock_azure_storage):
        """Test configuring the global persistence helper"""
        mock_client = AsyncMock()
        
        configure_persistence(mock_client)
        helper = get_persistence_helper()
        
        assert helper.temporal_client is mock_client
    
    @pytest.mark.asyncio
    async def test_persistence_context(self, mock_azure_storage):
        """Test the persistence context manager"""
        mock_blob, mock_stream = mock_azure_storage
        
        mock_client = AsyncMock()
        mock_handle = AsyncMock()
        # Make get_workflow_handle return an awaitable that returns mock_handle
        mock_client.get_workflow_handle = AsyncMock(return_value=mock_handle)
        
        async with with_persistence(mock_client) as p:
            data = {"test": "context"}
            uri, artifact_id = await p.create_json_artifact(data)
            
            # Verify signaling was attempted
            mock_client.get_workflow_handle.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_checkpoint_with_helper(self, mock_azure_storage):
        """Test checkpoint creation with helper"""
        mock_blob, mock_stream = mock_azure_storage
        
        helper = PersistenceHelper()
        
        run_id = "helper-run-123"
        state = {"step": 1, "data": "test"}
        
        checkpoint_id = await helper.checkpoint(run_id, state)
        assert checkpoint_id


class TestStorageBackendSelection:
    """Test storage backend selection"""
    
    def test_get_storage_backend_azure(self):
        """Test getting Azure storage backend"""
        with patch.dict(os.environ, {
            "AZURE_STORAGE_ACCOUNT": "testaccount",
            "AZURE_STORAGE_KEY": "testkey"
        }):
            storage = get_storage_backend()
            assert isinstance(storage, AzureStorage)


@pytest.mark.asyncio
async def test_delete_artifact():
    """Test artifact deletion"""
    with patch.dict(os.environ, {
        "AZURE_STORAGE_ACCOUNT": "testaccount",
        "AZURE_STORAGE_KEY": "testkey"
    }):
        with patch("core.persistence.utils.BlobServiceClient") as mock_client:
            # Mock the blob operations
            mock_blob = AsyncMock()
            mock_blob.delete_blob = AsyncMock()
            
            # Mock container and client
            mock_container = AsyncMock()
            mock_container.get_blob_client = MagicMock(return_value=mock_blob)
            
            mock_service = MagicMock()
            mock_service.get_container_client = MagicMock(return_value=mock_container)
            mock_service.get_blob_client = MagicMock(return_value=mock_blob)
            
            mock_client.from_connection_string.return_value = mock_service
            
            # Test deletion
            uri = "azure://artifacts/2024/01/01/test-artifact"
            result = await delete_artifact(uri)
            
            assert result is True
            mock_blob.delete_blob.assert_called_once()