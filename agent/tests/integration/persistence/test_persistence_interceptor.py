"""
Integration tests for the persistence interceptor.

Tests that the interceptor properly captures entities and lifecycle events
and sends them to the persistence workflow.
"""

import asyncio
import pytest
from datetime import timedelta
from typing import Dict, Any, List
from unittest.mock import MagicMock

from temporalio import workflow, activity
from temporalio.client import Client
from temporalio.testing import WorkflowEnvironment

from core.base_worker import create_persistence_enabled_worker
from core.interceptors.persistence import PersistenceConfig


# Test Workflows and Activities
@activity.defn
async def test_activity(data: str) -> Dict[str, Any]:
    """Test activity that returns entities."""
    import uuid
    return {
        "status": "processed",
        "items": [
            {
                "id": f"item-{uuid.uuid4().hex[:8]}",
                "name": f"Processed {data}",
                "type": "test_item"
            }
        ],
        "fields": [
            {
                "id": f"field-{uuid.uuid4().hex[:8]}",
                "key": "status",
                "value": "complete"
            }
        ]
    }


@workflow.defn
class TestWorkflow:
    """Test workflow that generates entities."""
    
    @workflow.run
    async def run(self, name: str) -> Dict[str, Any]:
        """Process and return entities."""
        # Execute activity
        activity_result = await workflow.execute_activity(
            test_activity,
            args=[f"test-{name}"],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"test_activity_{name}"
        )
        
        # Return entities for persistence
        return {
            "name": name,
            "items": [
                {
                    "id": f"wf-item-{workflow.uuid4().hex[:8]}",
                    "workflow_id": workflow.info().workflow_id,
                    "type": "workflow_item"
                }
            ],
            "documents": [
                {
                    "id": f"doc-{workflow.uuid4().hex[:8]}",
                    "title": f"Document for {name}",
                    "pages": 1
                }
            ],
            "fields": [
                {
                    "id": f"field-{workflow.uuid4().hex[:8]}",
                    "key": "workflow_name",
                    "value": name
                }
            ],
            "activity_result": activity_result
        }


@workflow.defn
class PersistenceCollectorWorkflow:
    """Workflow that collects persistence signals for testing."""
    
    def __init__(self):
        self.entity_batches: List[Dict[str, Any]] = []
        self.lifecycle_events: List[Dict[str, Any]] = []
        self.done = False
    
    @workflow.run
    async def run(self) -> Dict[str, Any]:
        """Wait for signals and return results."""
        await workflow.wait_condition(lambda: self.done)
        
        # Count entities by type
        items_count = 0
        docs_count = 0
        fields_count = 0
        
        for batch in self.entity_batches:
            for entity in batch.get('entities', []):
                if entity.get('entity_type') == 'items':
                    items_count += 1
                elif entity.get('entity_type') == 'documents':
                    docs_count += 1
                elif entity.get('entity_type') == 'fields':
                    fields_count += 1
        
        # Get unique event types
        event_types = list(set(e.get('event_type', '') for e in self.lifecycle_events))
        
        return {
            "entity_batches_count": len(self.entity_batches),
            "lifecycle_events_count": len(self.lifecycle_events),
            "items_count": items_count,
            "documents_count": docs_count,
            "fields_count": fields_count,
            "event_types": event_types,
            "entity_batches": self.entity_batches[:5],  # First 5 for inspection
            "lifecycle_events": self.lifecycle_events[:10],  # First 10 for inspection
        }
    
    @workflow.signal
    async def persist_entities(self, data: Dict[str, Any]) -> None:
        """Collect entity batches."""
        self.entity_batches.append(data)
    
    @workflow.signal
    async def track_lifecycle(self, data: Dict[str, Any]) -> None:
        """Collect lifecycle events."""
        self.lifecycle_events.append(data)
    
    @workflow.signal
    async def complete(self) -> None:
        """Mark as complete."""
        self.done = True
    
    @workflow.query
    def get_stats(self) -> Dict[str, Any]:
        """Get current statistics."""
        return {
            "entity_batches": len(self.entity_batches),
            "lifecycle_events": len(self.lifecycle_events),
        }


@pytest.mark.asyncio
async def test_persistence_interceptor_captures_entities():
    """Test that the persistence interceptor captures entities from workflow outputs."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create persistence-enabled worker
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="test-queue",
            workflows=[TestWorkflow, PersistenceCollectorWorkflow],
            activities=[test_activity],
            service_domain="test",
            persistence_workflow_id="test-collector",
            enable_entity_detection=True,
            enable_lifecycle_tracking=True,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start the persistence collector workflow
            collector_handle = await client.start_workflow(
                PersistenceCollectorWorkflow.run,
                id="test-collector",
                task_queue="test-queue",
            )
            
            # Run test workflow
            handle = await client.start_workflow(
                TestWorkflow.run,
                "test-run",
                id="test-workflow-1",
                task_queue="test-queue",
            )
            
            result = await handle.result()
            assert result["name"] == "test-run"
            assert len(result["items"]) == 1
            assert len(result["documents"]) == 1
            assert len(result["fields"]) == 1
            
            # Give time for signals to process
            await asyncio.sleep(0.5)
            
            # Signal completion and get results
            await collector_handle.signal("complete")
            collector_result = await collector_handle.result()
            
            # Verify entities were captured
            assert collector_result["entity_batches_count"] > 0, "No entity batches received"
            assert collector_result["items_count"] >= 2, f"Expected at least 2 items, got {collector_result['items_count']}"
            assert collector_result["documents_count"] >= 1, f"Expected at least 1 document, got {collector_result['documents_count']}"
            assert collector_result["fields_count"] >= 2, f"Expected at least 2 fields, got {collector_result['fields_count']}"


@pytest.mark.asyncio
async def test_persistence_interceptor_tracks_lifecycle():
    """Test that the persistence interceptor tracks workflow and activity lifecycle events."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create persistence-enabled worker
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="test-queue-lifecycle",
            workflows=[TestWorkflow, PersistenceCollectorWorkflow],
            activities=[test_activity],
            service_domain="test",
            persistence_workflow_id="test-collector-lifecycle",
            enable_entity_detection=False,  # Disable entity detection
            enable_lifecycle_tracking=True,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start the persistence collector workflow
            collector_handle = await client.start_workflow(
                PersistenceCollectorWorkflow.run,
                id="test-collector-lifecycle",
                task_queue="test-queue-lifecycle",
            )
            
            # Run test workflow
            handle = await client.start_workflow(
                TestWorkflow.run,
                "lifecycle-test",
                id="test-workflow-lifecycle",
                task_queue="test-queue-lifecycle",
            )
            
            await handle.result()
            
            # Give time for signals to process
            await asyncio.sleep(0.5)
            
            # Signal completion and get results
            await collector_handle.signal("complete")
            collector_result = await collector_handle.result()
            
            # Verify lifecycle events were tracked
            assert collector_result["lifecycle_events_count"] > 0, "No lifecycle events received"
            assert "workflow_start" in collector_result["event_types"], "workflow_start event not tracked"
            assert "workflow_complete" in collector_result["event_types"], "workflow_complete event not tracked"
            
            # Since entity detection is disabled, should have no entities
            assert collector_result["items_count"] == 0, "Items detected when entity detection disabled"


@pytest.mark.asyncio
async def test_persistence_disabled():
    """Test that persistence can be disabled entirely."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create config with persistence disabled
        config = PersistenceConfig(
            enabled=False,
            persistence_workflow_id="test-collector-disabled"
        )
        
        # Create persistence-enabled worker with disabled config
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="test-queue-disabled",
            workflows=[TestWorkflow, PersistenceCollectorWorkflow],
            activities=[test_activity],
            service_domain="test",
            persistence_config=config,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start the persistence collector workflow
            collector_handle = await client.start_workflow(
                PersistenceCollectorWorkflow.run,
                id="test-collector-disabled",
                task_queue="test-queue-disabled",
            )
            
            # Run test workflow
            handle = await client.start_workflow(
                TestWorkflow.run,
                "disabled-test",
                id="test-workflow-disabled",
                task_queue="test-queue-disabled",
            )
            
            result = await handle.result()
            assert result["name"] == "disabled-test"
            
            # Give time for signals (that shouldn't be sent)
            await asyncio.sleep(0.5)
            
            # Check stats - should be empty
            stats = await collector_handle.query(PersistenceCollectorWorkflow.get_stats)
            assert stats["entity_batches"] == 0, "Entity batches sent when persistence disabled"
            assert stats["lifecycle_events"] == 0, "Lifecycle events sent when persistence disabled"
            
            # Signal completion
            await collector_handle.signal("complete")


@pytest.mark.asyncio
async def test_multiple_workflows_persistence():
    """Test persistence with multiple concurrent workflow."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create persistence-enabled worker
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="test-queue-multi",
            workflows=[TestWorkflow, PersistenceCollectorWorkflow],
            activities=[test_activity],
            service_domain="test",
            persistence_workflow_id="test-collector-multi",
            enable_entity_detection=True,
            enable_lifecycle_tracking=True,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start the persistence collector workflow
            collector_handle = await client.start_workflow(
                PersistenceCollectorWorkflow.run,
                id="test-collector-multi",
                task_queue="test-queue-multi",
            )
            
            # Run multiple test workflows
            num_workflows = 5
            handles = []
            
            for i in range(num_workflows):
                handle = await client.start_workflow(
                    TestWorkflow.run,
                    f"multi-test-{i}",
                    id=f"test-workflow-multi-{i}",
                    task_queue="test-queue-multi",
                )
                handles.append(handle)
            
            # Wait for all to complete
            for handle in handles:
                await handle.result()
            
            # Give time for signals to process
            await asyncio.sleep(1)
            
            # Signal completion and get results
            await collector_handle.signal("complete")
            collector_result = await collector_handle.result()
            
            # Verify all workflows' entities were captured
            # Each workflow produces at least 2 items (1 from workflow, 1 from activity)
            assert collector_result["items_count"] >= num_workflows * 2, \
                f"Expected at least {num_workflows * 2} items, got {collector_result['items_count']}"
            
            # Each workflow produces 1 document
            assert collector_result["documents_count"] >= num_workflows, \
                f"Expected at least {num_workflows} documents, got {collector_result['documents_count']}"
            
            # Verify lifecycle events for all workflows
            assert collector_result["lifecycle_events_count"] >= num_workflows * 2, \
                f"Expected at least {num_workflows * 2} lifecycle events (start+complete per workflow)"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])