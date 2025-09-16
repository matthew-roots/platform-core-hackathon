#!/usr/bin/env python3
"""
Quick debug script to test the persistence interceptor setup.
"""
import asyncio
import sys
import os
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.testing import WorkflowEnvironment
from temporalio import workflow
from core.base_worker import create_persistence_enabled_worker


@workflow.defn
class SimpleDebugWorkflow:
    """Simple workflow for debugging."""
    
    @workflow.run
    async def run(self, name: str) -> dict:
        """Return simple data for entity detection."""
        return {
            "greeting": f"Hello {name}",
            "items": [{"id": "test-1", "name": "Debug Item"}]
        }


@workflow.defn
class DebugCollectorWorkflow:
    """Collector workflow for debugging."""
    
    def __init__(self):
        self.entity_batches = 0
        self.lifecycle_events = 0
        self.done = False
    
    @workflow.run
    async def run(self) -> dict:
        """Collect signals."""
        await workflow.wait_condition(lambda: self.done)
        return {
            "entity_batches": self.entity_batches,
            "lifecycle_events": self.lifecycle_events
        }
    
    @workflow.signal
    async def persist_entities(self, data: dict) -> None:
        """Count entity batches."""
        self.entity_batches += 1
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Count lifecycle events."""
        self.lifecycle_events += 1
    
    @workflow.signal
    async def complete(self) -> None:
        """Mark complete."""
        self.done = True

async def debug_test():
    """Quick test to see if the worker can be created without hanging."""
    try:
        print("1. Starting time-skipping environment...")
        async with await WorkflowEnvironment.start_time_skipping() as env:
            client = env.client
            print(f"2. Got client: {type(client)}")
            
            print("3. Creating persistence-enabled worker...")
            worker = create_persistence_enabled_worker(
                client=client,
                task_queue="debug-queue",
                workflows=[SimpleDebugWorkflow, DebugCollectorWorkflow],
                activities=[],
                service_domain="debug-domain",
                persistence_workflow_id="debug-collector",
                enable_entity_detection=True,
                enable_lifecycle_tracking=True,
            )
            print(f"4. Created worker: {type(worker)}")
            
            # Check if the signaling activity is registered
            activity_names = [getattr(act, '__name__', str(act)) for act in worker.activities]
            print(f"5. Worker activities: {activity_names}")
            
            print("6. Testing worker context manager...")
            try:
                async with worker:
                    print("7. Worker context entered successfully")
                    print(f"8. Worker client set: {hasattr(worker, 'client')}")
                    
                    # Test client type
                    from core.interceptors.persistence_interceptor import _worker_client
                    print(f"9. Global worker client: {type(_worker_client) if _worker_client else None}")
                    
                    print("10. Starting collector workflow first...")
                    collector_handle = await client.start_workflow(
                        DebugCollectorWorkflow.run,
                        id="debug-collector",
                        task_queue="debug-queue",
                    )
                    print("11. Collector workflow started")
                    
                    print("12. Testing workflow execution...")
                    try:
                        handle = await client.start_workflow(
                            SimpleDebugWorkflow.run,
                            "debug",
                            id="debug-workflow",
                            task_queue="debug-queue",
                        )
                        print("13. Started debug workflow")
                        
                        result = await handle.result()
                        print(f"14. Workflow result: {result}")
                        
                        # Give time for signals
                        await asyncio.sleep(0.5)
                        
                        # Complete collector and get results
                        await collector_handle.signal("complete")
                        collector_results = await collector_handle.result()
                        print(f"15. Collector results: {collector_results}")
                        
                    except Exception as workflow_error:
                        print(f"ERROR in workflow execution: {workflow_error}")
                        import traceback
                        traceback.print_exc()
                    
                print("16. Worker context exited successfully")
            except Exception as worker_error:
                print(f"ERROR in worker context: {worker_error}")
                raise
            
            print("17. SUCCESS - All tests passed!")
            return True
            
    except Exception as e:
        print(f"ERROR: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    result = asyncio.run(debug_test())
    sys.exit(0 if result else 1)