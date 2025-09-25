"""
Integration tests for lifecycle tracking in the persistence layer.

Tests that workflow and activity lifecycle events are properly tracked
and sent to the persistence workflow.
"""

import asyncio
import pytest
from datetime import timedelta
from typing import Dict, Any, List

from temporalio import workflow, activity
from temporalio.client import Client
from temporalio.testing import WorkflowEnvironment
from temporalio.exceptions import ActivityError

from core.base_worker import create_persistence_enabled_worker


@activity.defn
async def successful_activity(name: str) -> str:
    """Activity that succeeds."""
    await asyncio.sleep(0.1)
    return f"Success: {name}"


@activity.defn
async def failing_activity(name: str) -> str:
    """Activity that always fails."""
    raise ValueError(f"Intentional failure for {name}")


@activity.defn
async def slow_activity(name: str) -> str:
    """Activity that takes time."""
    await asyncio.sleep(1)
    return f"Slow result: {name}"


@workflow.defn
class LifecycleTestWorkflow:
    """Workflow for testing lifecycle tracking."""
    
    @workflow.run
    async def run(self, test_type: str) -> Dict[str, Any]:
        """Execute different scenarios for lifecycle testing."""
        
        if test_type == "simple":
            # Simple successful execution
            return {"status": "complete", "test": test_type}
        
        elif test_type == "with_activity":
            # Execute an activity
            result = await workflow.execute_activity(
                successful_activity,
                args=["test-activity"],
                start_to_close_timeout=timedelta(seconds=10),
                activity_id="test_activity_success"
            )
            return {"status": "complete", "activity_result": result}
        
        elif test_type == "with_failing_activity":
            # Execute an activity that will fail
            try:
                await workflow.execute_activity(
                    failing_activity,
                    args=["failing-test"],
                    start_to_close_timeout=timedelta(seconds=10),
                    retry_policy=workflow.RetryPolicy(maximum_attempts=2),
                    activity_id="test_activity_failing"
                )
            except ActivityError as e:
                return {"status": "activity_failed", "error": str(e)}
        
        elif test_type == "multiple_activities":
            # Execute multiple activities
            results = []
            for i in range(3):
                result = await workflow.execute_activity(
                    successful_activity,
                    args=[f"activity-{i}"],
                    start_to_close_timeout=timedelta(seconds=10),
                    activity_id=f"test_activity_{i}"
                )
                results.append(result)
            return {"status": "complete", "results": results}
        
        elif test_type == "error":
            # Workflow that errors
            raise RuntimeError("Intentional workflow error")
        
        else:
            return {"status": "unknown_type"}


@workflow.defn
class LifecycleCollectorWorkflow:
    """Workflow that collects lifecycle events for analysis."""
    
    def __init__(self):
        self.lifecycle_events: List[Dict[str, Any]] = []
        self.done = False
    
    @workflow.run
    async def run(self) -> Dict[str, Any]:
        """Collect lifecycle events and return analysis."""
        await workflow.wait_condition(lambda: self.done)
        
        # Analyze lifecycle events
        event_types = {}
        workflow_events = []
        activity_events = []
        
        for event in self.lifecycle_events:
            event_type = event.get('event_type', 'unknown')
            event_types[event_type] = event_types.get(event_type, 0) + 1
            
            if 'workflow' in event_type:
                workflow_events.append(event)
            elif 'activity' in event_type:
                activity_events.append(event)
        
        # Extract unique workflow IDs and activity IDs
        workflow_ids = set()
        activity_ids = set()
        
        for event in self.lifecycle_events:
            if event.get('workflow_id'):
                workflow_ids.add(event['workflow_id'])
            if event.get('activity_id'):
                activity_ids.add(event['activity_id'])
        
        return {
            "total_events": len(self.lifecycle_events),
            "event_types": event_types,
            "workflow_events_count": len(workflow_events),
            "activity_events_count": len(activity_events),
            "unique_workflows": len(workflow_ids),
            "unique_activities": len(activity_ids),
            "events": self.lifecycle_events[:20]  # First 20 for inspection
        }
    
    @workflow.signal
    async def track_lifecycle(self, data: Dict[str, Any]) -> None:
        """Collect lifecycle events."""
        self.lifecycle_events.append(data)
    
    @workflow.signal
    async def persist_entities(self, data: Dict[str, Any]) -> None:
        """Ignore entity persistence for this test."""
        pass
    
    @workflow.signal
    async def complete(self) -> None:
        """Mark as complete."""
        self.done = True


@pytest.mark.asyncio
async def test_workflow_lifecycle_tracking():
    """Test that workflow lifecycle events are tracked."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create worker with lifecycle tracking enabled
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="lifecycle-queue",
            workflows=[LifecycleTestWorkflow, LifecycleCollectorWorkflow],
            activities=[successful_activity, failing_activity, slow_activity],
            persistence_workflow_id="lifecycle-collector-workflow",
            enable_entity_detection=False,  # Focus on lifecycle
            enable_lifecycle_tracking=True,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start collector
            collector_handle = await client.start_workflow(
                LifecycleCollectorWorkflow.run,
                id="lifecycle-collector-workflow",
                task_queue="lifecycle-queue",
            )
            
            # Run simple workflow
            handle = await client.start_workflow(
                LifecycleTestWorkflow.run,
                "simple",
                id="lifecycle-test-simple",
                task_queue="lifecycle-queue",
            )
            await handle.result()
            
            # Give time for signals
            await asyncio.sleep(0.5)
            
            # Get results
            await collector_handle.signal("complete")
            results = await collector_handle.result()
            
            # Verify workflow lifecycle events
            assert results["total_events"] > 0, "No lifecycle events captured"
            assert "workflow_start" in results["event_types"], "workflow_start not tracked"
            assert "workflow_complete" in results["event_types"], "workflow_complete not tracked"
            
            # Should have events for both the test workflow and collector workflow
            assert results["unique_workflows"] >= 2


@pytest.mark.asyncio
async def test_activity_lifecycle_tracking():
    """Test that activity lifecycle events are tracked."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create worker
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="lifecycle-activity-queue",
            workflows=[LifecycleTestWorkflow, LifecycleCollectorWorkflow],
            activities=[successful_activity, failing_activity, slow_activity],
            persistence_workflow_id="lifecycle-collector-activity",
            enable_entity_detection=False,
            enable_lifecycle_tracking=True,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start collector
            collector_handle = await client.start_workflow(
                LifecycleCollectorWorkflow.run,
                id="lifecycle-collector-activity",
                task_queue="lifecycle-activity-queue",
            )
            
            # Run workflow with activity
            handle = await client.start_workflow(
                LifecycleTestWorkflow.run,
                "with_activity",
                id="lifecycle-test-activity",
                task_queue="lifecycle-activity-queue",
            )
            await handle.result()
            
            # Give time for signals
            await asyncio.sleep(0.5)
            
            # Get results
            await collector_handle.signal("complete")
            results = await collector_handle.result()
            
            # Verify activity lifecycle events
            assert results["activity_events_count"] > 0, "No activity events captured"
            assert results["unique_activities"] >= 1, "No unique activities tracked"
            
            # Check for activity-specific events
            # Note: The exact event types depend on the interceptor implementation
            # but we should see some activity-related events
            activity_event_found = any(
                'activity' in event_type.lower() 
                for event_type in results["event_types"].keys()
            )
            assert activity_event_found, "No activity events found in event types"


@pytest.mark.asyncio
async def test_workflow_error_lifecycle():
    """Test that workflow errors are tracked in lifecycle."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create worker
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="lifecycle-error-queue",
            workflows=[LifecycleTestWorkflow, LifecycleCollectorWorkflow],
            activities=[successful_activity, failing_activity, slow_activity],
            persistence_workflow_id="lifecycle-collector-error",
            enable_entity_detection=False,
            enable_lifecycle_tracking=True,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start collector
            collector_handle = await client.start_workflow(
                LifecycleCollectorWorkflow.run,
                id="lifecycle-collector-error",
                task_queue="lifecycle-error-queue",
            )
            
            # Run workflow that will error
            handle = await client.start_workflow(
                LifecycleTestWorkflow.run,
                "error",
                id="lifecycle-test-error",
                task_queue="lifecycle-error-queue",
            )
            
            # Expect this to raise
            try:
                await handle.result()
                assert False, "Workflow should have failed"
            except Exception:
                pass  # Expected
            
            # Give time for signals
            await asyncio.sleep(0.5)
            
            # Get results
            await collector_handle.signal("complete")
            results = await collector_handle.result()
            
            # Verify error lifecycle events
            assert results["total_events"] > 0, "No lifecycle events captured"
            assert "workflow_start" in results["event_types"], "workflow_start not tracked"
            
            # Should have an error event
            error_event_found = any(
                'error' in event_type.lower() or 'fail' in event_type.lower()
                for event_type in results["event_types"].keys()
            )
            assert error_event_found, "No error events found"


@pytest.mark.asyncio
async def test_multiple_activities_lifecycle():
    """Test lifecycle tracking with multiple activities."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create worker
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="lifecycle-multi-queue",
            workflows=[LifecycleTestWorkflow, LifecycleCollectorWorkflow],
            activities=[successful_activity, failing_activity, slow_activity],
            persistence_workflow_id="lifecycle-collector-multi",
            enable_entity_detection=False,
            enable_lifecycle_tracking=True,
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start collector
            collector_handle = await client.start_workflow(
                LifecycleCollectorWorkflow.run,
                id="lifecycle-collector-multi",
                task_queue="lifecycle-multi-queue",
            )
            
            # Run workflow with multiple activities
            handle = await client.start_workflow(
                LifecycleTestWorkflow.run,
                "multiple_activities",
                id="lifecycle-test-multi",
                task_queue="lifecycle-multi-queue",
            )
            await handle.result()
            
            # Give time for signals
            await asyncio.sleep(0.5)
            
            # Get results
            await collector_handle.signal("complete")
            results = await collector_handle.result()
            
            # Should have tracked multiple activities
            assert results["unique_activities"] >= 3, f"Expected at least 3 activities, got {results['unique_activities']}"
            
            # Should have multiple activity events
            assert results["activity_events_count"] >= 3, "Not enough activity events captured"


@pytest.mark.asyncio
async def test_lifecycle_tracking_disabled():
    """Test that lifecycle tracking can be disabled."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create worker with lifecycle tracking DISABLED
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="lifecycle-disabled-queue",
            workflows=[LifecycleTestWorkflow, LifecycleCollectorWorkflow],
            activities=[successful_activity],
            persistence_workflow_id="lifecycle-collector-disabled",
            enable_entity_detection=False,
            enable_lifecycle_tracking=False,  # DISABLED
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start collector
            collector_handle = await client.start_workflow(
                LifecycleCollectorWorkflow.run,
                id="lifecycle-collector-disabled",
                task_queue="lifecycle-disabled-queue",
            )
            
            # Run workflow
            handle = await client.start_workflow(
                LifecycleTestWorkflow.run,
                "with_activity",
                id="lifecycle-test-disabled",
                task_queue="lifecycle-disabled-queue",
            )
            await handle.result()
            
            # Give time for signals (that shouldn't come)
            await asyncio.sleep(0.5)
            
            # Get results
            await collector_handle.signal("complete")
            results = await collector_handle.result()
            
            # Should have minimal or no events (only the collector workflow itself)
            # The test workflow's events should not be tracked
            assert results["total_events"] <= 2, f"Too many events when tracking disabled: {results['total_events']}"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])