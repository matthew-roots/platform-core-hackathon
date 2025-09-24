"""
Example usage of persistence utilities.

This script demonstrates how to use the persistence utilities in different scenarios:
1. Simple artifact creation and retrieval
2. Using the PersistenceHelper with a Temporal client
3. Creating checkpoints
4. Bulk operations
"""

import asyncio
import tempfile
import os
import shutil
from datetime import datetime
from unittest.mock import AsyncMock

# Import our persistence utilities
from .utils import (
    create_artifact,
    fetch_artifact,
    fetch_artifact_json,
    checkpoint,
    create_json_artifact,
    create_text_artifact,
    bulk_create_artifacts,
)
from .worker_utils import (
    PersistenceHelper,
    configure_persistence,
    with_persistence,
)


async def example_basic_usage():
    """Example of basic artifact operations"""
    print("=== Basic Artifact Operations ===")
    
    # Create a JSON artifact
    data = {
        "timestamp": datetime.now().isoformat(),
        "user_id": "user-123",
        "action": "login",
        "metadata": {"ip": "192.168.1.1", "user_agent": "test"}
    }
    
    uri, artifact_id = await create_json_artifact(data)
    print(f"Created JSON artifact: {artifact_id}")
    print(f"URI: {uri}")
    
    # Retrieve the artifact
    retrieved_data = await fetch_artifact_json(uri)
    print(f"Retrieved data: {retrieved_data}")
    
    # Create a text artifact
    text = "This is a log entry\nwith multiple lines\nand some metadata"
    text_uri, text_id = await create_text_artifact(text)
    print(f"Created text artifact: {text_id}")
    
    return [(uri, artifact_id), (text_uri, text_id)]


async def example_with_helper():
    """Example using PersistenceHelper"""
    print("\n=== Using PersistenceHelper ===")
    
    # Create a mock Temporal client
    mock_client = AsyncMock()
    mock_handle = AsyncMock()
    mock_client.get_workflow_handle.return_value = mock_handle
    
    # Configure global persistence
    configure_persistence(mock_client)
    
    # Use the helper
    helper = PersistenceHelper(mock_client)
    
    # Create artifacts through the helper
    workflow_state = {
        "current_step": "data_processing",
        "completed_steps": ["input_validation", "data_loading"],
        "progress": 0.6,
        "error_count": 0
    }
    
    uri, artifact_id = await helper.create_json_artifact(
        workflow_state,
        metadata={"workflow_id": "wf-456", "step": "state_save"}
    )
    
    print(f"Created workflow state artifact: {artifact_id}")
    
    # Verify the mock was called (would signal to persistence workflow)
    if mock_client.get_workflow_handle.called:
        print("✓ Temporal client signaling was attempted")
    
    return uri, artifact_id


async def example_checkpoint():
    """Example of checkpoint creation"""
    print("\n=== Checkpoint Creation ===")
    
    run_id = "workflow-run-789"
    
    # Create some artifacts first
    artifacts = await bulk_create_artifacts([
        ({"step": 1, "result": "success"}, "application/json", {"step": "1"}),
        ({"step": 2, "result": "in_progress"}, "application/json", {"step": "2"}),
        ("Processing log output", "text/plain", {"type": "log"}),
    ])
    
    artifact_ids = [artifact_id for _, artifact_id in artifacts]
    print(f"Created {len(artifact_ids)} artifacts: {artifact_ids}")
    
    # Create checkpoint linking to these artifacts
    checkpoint_state = {
        "current_step": 2,
        "total_steps": 5,
        "completed_artifacts": artifact_ids,
        "next_action": "process_step_3"
    }
    
    checkpoint_id = await checkpoint(
        run_id=run_id,
        state=checkpoint_state,
        artifact_ids=artifact_ids
    )
    
    print(f"Created checkpoint: {checkpoint_id}")
    print(f"Checkpoint links to {len(artifact_ids)} artifacts")
    
    return checkpoint_id


async def example_context_manager():
    """Example using the context manager"""
    print("\n=== Using Context Manager ===")
    
    mock_client = AsyncMock()
    mock_handle = AsyncMock()
    mock_client.get_workflow_handle.return_value = mock_handle
    
    # Use persistence within a context
    async with with_persistence(mock_client) as p:
        task_result = {
            "task_id": "task-456",
            "status": "completed",
            "duration_ms": 1500,
            "output": "Task completed successfully"
        }
        
        uri, artifact_id = await p.create_json_artifact(
            task_result,
            metadata={"task_type": "data_validation"}
        )
        
        print(f"Created task result artifact: {artifact_id}")
        
        # The context automatically handles the client configuration
        if mock_client.get_workflow_handle.called:
            print("✓ Context manager properly configured client")
    
    return uri, artifact_id


async def main():
    """Run all examples"""
    # Setup temporary storage for this example
    temp_dir = tempfile.mkdtemp()
    original_path = os.environ.get("LOCAL_STORAGE_PATH")
    
    try:
        # Configure for local storage
        os.environ["LOCAL_STORAGE_PATH"] = temp_dir
        os.environ["ARTIFACT_STORAGE_TYPE"] = "local"
        
        print("Persistence Utilities Example")
        print("=" * 40)
        
        # Run examples
        await example_basic_usage()
        await example_with_helper()
        await example_checkpoint()
        await example_context_manager()
        
        print("\n=== Example Complete ===")
        print(f"All artifacts stored in: {temp_dir}")
        print("Check the directory to see the created files and metadata")
        
        # List created files
        for root, dirs, files in os.walk(temp_dir):
            for file in files:
                file_path = os.path.join(root, file)
                rel_path = os.path.relpath(file_path, temp_dir)
                print(f"  - {rel_path}")
        
    finally:
        # Cleanup
        if original_path:
            os.environ["LOCAL_STORAGE_PATH"] = original_path
        else:
            os.environ.pop("LOCAL_STORAGE_PATH", None)
        
        # Note: In a real scenario, you might want to keep the temp directory
        # for inspection. For this example, we'll clean it up.
        # shutil.rmtree(temp_dir)
        print(f"\nTemporary storage preserved at: {temp_dir}")


if __name__ == "__main__":
    asyncio.run(main())