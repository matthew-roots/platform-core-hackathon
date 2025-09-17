"""
Integration tests for the base worker with persistence capabilities.

Tests the PersistenceEnabledWorker and factory functions.
"""

import asyncio
import pytest
from datetime import timedelta
from typing import Dict, Any, List
from unittest.mock import patch, AsyncMock

from temporalio import workflow, activity
from temporalio.client import Client
from temporalio.testing import WorkflowEnvironment

from core.base_worker import (
    create_persistence_enabled_worker,
    create_minimal_persistence_worker,
    create_entity_only_persistence_worker,
    PersistenceEnabledWorker,
)
from core.interceptors.persistence import PersistenceConfig
# Activity is no longer needed since we use direct workflow signaling


@activity.defn
async def simple_activity(name: str) -> str:
    """Simple test activity."""
    return f"Hello, {name}!"


@workflow.defn
class SimpleWorkflow:
    """Simple test workflow."""
    
    @workflow.run
    async def run(self, name: str) -> Dict[str, Any]:
        """Run simple workflow."""
        result = await workflow.execute_activity(
            simple_activity,
            args=[name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"simple_activity_{name}"
        )
        
        return {
            "greeting": result,
            "items": [{"id": f"item-{name}", "type": "test"}],
            "documents": [{"id": f"doc-{name}", "title": f"Document for {name}"}],
            "fields": [{"id": f"field-{name}", "key": "name", "value": name}]
        }


@workflow.defn
class CollectorWorkflow:
    """Collects persistence signals for testing."""
    
    def __init__(self):
        self.entity_batches = 0
        self.lifecycle_events = 0
        self.done = False
    
    @workflow.run
    async def run(self) -> Dict[str, Any]:
        """Collect and return stats."""
        await workflow.wait_condition(lambda: self.done)
        return {
            "entity_batches": self.entity_batches,
            "lifecycle_events": self.lifecycle_events
        }
    
    @workflow.signal
    async def persist_entities(self, data: Dict[str, Any]) -> None:
        """Count entity batches."""
        self.entity_batches += 1
    
    @workflow.signal
    async def track_lifecycle(self, data: Dict[str, Any]) -> None:
        """Count lifecycle events."""
        self.lifecycle_events += 1
    
    @workflow.signal
    async def complete(self) -> None:
        """Mark complete."""
        self.done = True


@pytest.mark.asyncio
async def test_create_persistence_enabled_worker():
    """Test the main factory function for creating persistence-enabled workers."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
    
    # Create persistence-enabled worker using factory function
    worker = create_persistence_enabled_worker(
        client=client,
        task_queue="base-worker-queue",
        workflows=[SimpleWorkflow, CollectorWorkflow],
        activities=[simple_activity],
        service_domain="test-domain",
        persistence_workflow_id="base-worker-collector",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True,
    )
    
    # Verify worker was created correctly
    assert isinstance(worker, PersistenceEnabledWorker)
    assert worker.service_domain == "test-domain"
    assert worker.persistence_config.persistence_workflow_id == "base-worker-collector"
    assert worker.persistence_config.entity_detection_enabled
    assert worker.persistence_config.lifecycle_tracking_enabled
    
    # Note: Signal activity no longer auto-registered since we use direct workflow signaling
    
    # Start worker and workflows in the right order
    async with worker:
        print("Starting collector workflow...")
        # Start collector
        collector_handle = await client.start_workflow(
            CollectorWorkflow.run,
            id="base-worker-collector",
            task_queue="base-worker-queue",
        )
        print("Collector workflow started")
        
        # Give collector time to start
        await asyncio.sleep(0.1)
        
        print("Starting test workflow...")
        # Run test workflow
        handle = await client.start_workflow(
            SimpleWorkflow.run,
            "test",
            id="base-worker-test",
            task_queue="base-worker-queue",
        )
        print("Waiting for test workflow result...")
        await handle.result()
        print("Test workflow completed")
        
        # Give time for signals
        await asyncio.sleep(0.5)
        
        # Check results
        await collector_handle.signal("complete")
        results = await collector_handle.result()
        
        # Should have both entities and lifecycle events from interceptor signaling
        print(f"Collector results: {results}")
        assert results["entity_batches"] > 0, "No entity batches received"
        assert results["lifecycle_events"] > 0, "No lifecycle events received"


@pytest.mark.asyncio
async def test_create_minimal_persistence_worker():
    """Test the factory function for minimal persistence (lifecycle only)."""
    # Connect to the real Temporal server for integration testing
    client = await Client.connect("localhost:7233")
    
    # Create minimal persistence worker (lifecycle only)
    worker = create_minimal_persistence_worker(
            client=client,
            task_queue="minimal-queue",
            workflows=[SimpleWorkflow, CollectorWorkflow],
            activities=[simple_activity],
        )
        
    # Verify configuration
    assert isinstance(worker, PersistenceEnabledWorker)
    assert not worker.persistence_config.entity_detection_enabled
    assert worker.persistence_config.lifecycle_tracking_enabled
    
    # Start worker and workflows in the right order
    async with worker:
        # Start collector
        collector_handle = await client.start_workflow(
                CollectorWorkflow.run,
                id="minimal-collector",
                task_queue="minimal-queue",
            )
            
        # Run test workflow
        handle = await client.start_workflow(
                SimpleWorkflow.run,
                "minimal-test",
                id="minimal-test-workflow",
                task_queue="minimal-queue",
            )
        await handle.result()
        
        # Give time for signals
        await asyncio.sleep(0.5)
        
        # Check results
        await collector_handle.signal("complete")
        results = await collector_handle.result()
            
        # Should have lifecycle events but no entities
        assert results["entity_batches"] == 0, "Entity batches received when detection disabled"
        assert results["lifecycle_events"] > 0, "No lifecycle events received"


@pytest.mark.asyncio
async def test_create_entity_only_persistence_worker():
    """Test the factory function for entity-only persistence (no lifecycle)."""
    # Connect to the real Temporal server for integration testing
    client = await Client.connect("localhost:7233")
    
    # Create entity-only persistence worker
    worker = create_entity_only_persistence_worker(
        client=client,
        task_queue="entity-only-queue",
        workflows=[SimpleWorkflow, CollectorWorkflow],
        activities=[simple_activity],
    )
    
    # Verify configuration
    assert isinstance(worker, PersistenceEnabledWorker)
    assert worker.persistence_config.entity_detection_enabled
    assert not worker.persistence_config.lifecycle_tracking_enabled
    
    # Start worker and workflows in the right order
    async with worker:
        # Start collector
        collector_handle = await client.start_workflow(
            CollectorWorkflow.run,
            id="entity-only-collector",
            task_queue="entity-only-queue",
        )
        
        # Run test workflow
        handle = await client.start_workflow(
            SimpleWorkflow.run,
            "entity-only-test",
            id="entity-only-test-workflow",
            task_queue="entity-only-queue",
        )
        await handle.result()
        
        # Give time for signals
        await asyncio.sleep(0.5)
        
        # Check results
        await collector_handle.signal("complete")
        results = await collector_handle.result()
        
        # Should have entities but no lifecycle events
        assert results["entity_batches"] > 0, "No entity batches received"
        assert results["lifecycle_events"] == 0, "Lifecycle events received when tracking disabled"


@pytest.mark.asyncio
async def test_custom_persistence_config():
    """Test creating a worker with custom persistence configuration."""
    # Connect to the real Temporal server for integration testing
    client = await Client.connect("localhost:7233")
    
    # Create custom config
    custom_config = PersistenceConfig(
        enabled=True,
        entity_detection_enabled=True,
        lifecycle_tracking_enabled=False,
        persistence_workflow_id="custom-config-collector",
        batch_size=50,
        max_entity_size_bytes=10000,
    )
    
    # Create worker with custom config
    worker = create_persistence_enabled_worker(
        client=client,
        task_queue="custom-config-queue",
        workflows=[SimpleWorkflow, CollectorWorkflow],
        activities=[simple_activity],
        persistence_config=custom_config,  # Use custom config
    )
    
    # Verify custom config was used
    assert worker.persistence_config.batch_size == 50
    assert worker.persistence_config.max_entity_size_bytes == 10000
    assert not worker.persistence_config.lifecycle_tracking_enabled
    
    # Start worker and workflows in the right order
    async with worker:
        # Start collector
        collector_handle = await client.start_workflow(
            CollectorWorkflow.run,
            id="custom-config-collector",
            task_queue="custom-config-queue",
        )
        
        # Run test workflow
        handle = await client.start_workflow(
            SimpleWorkflow.run,
            "custom-test",
            id="custom-config-test",
            task_queue="custom-config-queue",
        )
        await handle.result()
        
        # Give time for signals
        await asyncio.sleep(0.5)
        
        # Check results
        await collector_handle.signal("complete")
        results = await collector_handle.result()
        
        # Should have entities but no lifecycle (per custom config)
        assert results["entity_batches"] > 0, "No entity batches received"
        assert results["lifecycle_events"] == 0, "Lifecycle events received when disabled in config"


@pytest.mark.asyncio
async def test_worker_stats_and_config():
    """Test getting persistence stats and configuration from worker."""
    # Connect to the real Temporal server for integration testing
    client = await Client.connect("localhost:7233")
    
    # Create worker
    worker = create_persistence_enabled_worker(
        client=client,
        task_queue="stats-queue",
        workflows=[SimpleWorkflow],
        activities=[simple_activity],
        service_domain="stats-domain",
        persistence_workflow_id="stats-collector",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True,
    )
    
    # Get persistence config
    config = worker.get_persistence_config()
    assert config.enabled
    assert config.entity_detection_enabled
    assert config.lifecycle_tracking_enabled
    assert config.persistence_workflow_id == "stats-collector"
    
    # Get persistence stats
    stats = worker.get_persistence_stats()
    assert stats["enabled"]
    assert stats["entity_detection_enabled"]
    assert stats["lifecycle_tracking_enabled"]
    assert stats["persistence_workflow_id"] == "stats-collector"
    assert stats["batch_size"] == config.batch_size
    assert stats["max_entity_size_bytes"] == config.max_entity_size_bytes


@pytest.mark.asyncio
async def test_multiple_workers_different_configs():
    """Test running multiple workers with different persistence configurations."""
    # Connect to the real Temporal server for integration testing
    client = await Client.connect("localhost:7233")
    
    # Create worker 1: full persistence
    worker1 = create_persistence_enabled_worker(
        client=client,
        task_queue="multi-queue-1",
        workflows=[SimpleWorkflow, CollectorWorkflow],
        activities=[simple_activity],
        persistence_workflow_id="multi-collector-1",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True,
    )
    
    # Create worker 2: entities only
    worker2 = create_entity_only_persistence_worker(
        client=client,
        task_queue="multi-queue-2",
        workflows=[SimpleWorkflow, CollectorWorkflow],
        activities=[simple_activity],
    )
    
    # Start both workers concurrently
    async with worker1, worker2:
        # Start two collectors
        collector1_handle = await client.start_workflow(
            CollectorWorkflow.run,
            id="multi-collector-1",
            task_queue="multi-queue-1",
        )
        
        collector2_handle = await client.start_workflow(
            CollectorWorkflow.run,
            id="multi-collector-2",
            task_queue="multi-queue-2",
        )
        
        # Run workflows on different queues
        handle1 = await client.start_workflow(
            SimpleWorkflow.run,
            "worker1-test",
            id="multi-test-1",
            task_queue="multi-queue-1",
        )
        
        handle2 = await client.start_workflow(
            SimpleWorkflow.run,
            "worker2-test",
            id="multi-test-2",
            task_queue="multi-queue-2",
        )
        
        await handle1.result()
        await handle2.result()
        
        # Give time for signals
        await asyncio.sleep(0.5)
        
        # Check results for worker 1 (full persistence)
        await collector1_handle.signal("complete")
        results1 = await collector1_handle.result()
        assert results1["entity_batches"] > 0
        assert results1["lifecycle_events"] > 0
        
        # Check results for worker 2 (entities only)
        await collector2_handle.signal("complete")
        results2 = await collector2_handle.result()
        assert results2["entity_batches"] > 0
        assert results2["lifecycle_events"] == 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])