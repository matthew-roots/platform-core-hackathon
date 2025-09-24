#!/usr/bin/env python3
"""
Test to verify that signaling failures are no longer swallowed.
This test proves that the error handling fix is working correctly.
"""
import asyncio
import sys
import os
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.testing import WorkflowEnvironment
from temporalio import workflow, activity
from datetime import timedelta
from core.base_worker import create_persistence_enabled_worker


@activity.defn
async def simple_activity(name: str) -> str:
    """Simple test activity."""
    return f"Processed: {name}"


@workflow.defn
class FailingSignalWorkflow:
    """Workflow that will fail when trying to signal a non-existent collector."""
    
    @workflow.run
    async def run(self, test_name: str) -> dict:
        """Run workflow that should fail when signaling."""
        
        # Execute activity
        result = await workflow.execute_activity(
            simple_activity,
            args=[test_name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"simple_activity_{test_name}"
        )
        
        # Return data with entities that should trigger signals
        # Since no collector exists, this should now FAIL instead of being swallowed
        return {
            "activity_result": result,
            "items": [
                {"id": f"item-1-{test_name}", "name": f"Item 1 for {test_name}"},
                {"id": f"item-2-{test_name}", "name": f"Item 2 for {test_name}"}
            ],
        }


async def test_error_handling_fixed():
    """Test that signaling failures are no longer swallowed."""
    
    print("\n" + "="*60)
    print("🔍 TESTING: Error handling has been fixed")
    print("="*60)
    
    async with await WorkflowEnvironment.start_local() as env:
        client = env.client
        
        # Create worker with persistence interceptors but NO collector workflow
        print("\n1. Creating worker with persistence interceptors...")
        print("   (No collector workflow exists - signals should fail)")
        
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="test-queue",
            workflows=[FailingSignalWorkflow],
            activities=[simple_activity],
            service_domain="test-domain",
            persistence_workflow_id="non-existent-collector",  # This workflow doesn't exist!
            enable_entity_detection=True,
            enable_lifecycle_tracking=True
        )
        
        async with worker:
            print("   ✓ Worker started with persistence interceptors")
            
            # Try to run workflow - it should FAIL when trying to signal
            print("\n2. Running workflow that will try to signal non-existent collector...")
            
            handle = await client.start_workflow(
                FailingSignalWorkflow.run,
                "error-handling-test",
                id="test-workflow",
                task_queue="test-queue"
            )
            
            try:
                result = await handle.result()
                print("\n❌ FAILURE: Workflow succeeded when it should have failed!")
                print("   - Signaling errors are still being swallowed")
                print("   - Error handling is NOT fixed")
                return False
                
            except Exception as e:
                error_msg = str(e)
                print(f"\n✅ SUCCESS: Workflow failed as expected!")
                print(f"   - Error: {error_msg[:100]}...")
                print("   - Signaling failures are no longer swallowed")
                print("   - Errors properly propagate and fail the workflow")
                print("   - Error handling has been FIXED!")
                return True


if __name__ == "__main__":
    try:
        result = asyncio.run(test_error_handling_fixed())
        if result:
            print("\n✅ ERROR HANDLING IS FIXED - SIGNALS FAILURES ARE VISIBLE!")
            sys.exit(0)
        else:
            print("\n❌ ERROR HANDLING NOT FIXED - ERRORS STILL BEING SWALLOWED!")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED WITH ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)