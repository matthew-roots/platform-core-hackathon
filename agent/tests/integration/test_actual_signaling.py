#!/usr/bin/env python3
"""
Test to PROVE whether signaling is actually working or just hiding errors.
This test will show the TRUTH about whether signals are being delivered.
"""
import asyncio
import sys
import os
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.testing import WorkflowEnvironment
from temporalio import workflow, activity
from temporalio.worker import Worker
from datetime import timedelta
from core.base_worker import create_persistence_enabled_worker


@activity.defn
async def test_activity(name: str) -> str:
    """Simple test activity."""
    return f"Processed: {name}"


@workflow.defn
class SignalProducerWorkflow:
    """Workflow that should produce signals."""
    
    @workflow.run
    async def run(self, test_name: str) -> dict:
        """Run workflow that should trigger persistence signals."""
        
        # Execute activity
        result = await workflow.execute_activity(
            test_activity,
            args=[test_name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"test_activity_{test_name}"
        )
        
        # Return data with entities that SHOULD trigger signals
        return {
            "activity_result": result,
            "items": [
                {"id": f"item-1-{test_name}", "name": f"Item 1 for {test_name}"},
                {"id": f"item-2-{test_name}", "name": f"Item 2 for {test_name}"}
            ],
            "documents": [
                {"id": f"doc-1-{test_name}", "title": f"Document for {test_name}"}
            ],
            "fields": [
                {"id": f"field-1-{test_name}", "key": "status", "value": "complete"}
            ]
        }


@workflow.defn
class SignalReceiverWorkflow:
    """Workflow that receives signals to verify they're actually sent."""
    
    def __init__(self):
        self.signals_received = []
        self.done = False
    
    @workflow.run
    async def run(self) -> dict:
        """Wait for signals and return what was received."""
        # Wait up to 5 seconds for signals
        await workflow.wait_condition(lambda: self.done or len(self.signals_received) > 0, timeout=timedelta(seconds=5))
        
        return {
            "total_signals": len(self.signals_received),
            "signal_types": [s["type"] for s in self.signals_received],
            "has_entities": any(s["type"] == "persist_entities" for s in self.signals_received),
            "has_lifecycle": any(s["type"] == "track_lifecycle" for s in self.signals_received),
            "signals": self.signals_received[:10]  # First 10 for inspection
        }
    
    @workflow.signal
    async def persist_entities(self, data: dict) -> None:
        """Receive entity persistence signals."""
        print(f"RECEIVER: Got persist_entities signal with {len(data.get('entities', []))} entities")
        self.signals_received.append({"type": "persist_entities", "data": data})
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Receive lifecycle tracking signals."""
        print(f"RECEIVER: Got track_lifecycle signal: {data.get('event_type')}")
        self.signals_received.append({"type": "track_lifecycle", "data": data})
    
    @workflow.signal
    async def complete(self) -> None:
        """Mark as complete."""
        self.done = True


async def test_actual_signaling():
    """Test whether signals are ACTUALLY being sent or just errors being hidden."""
    
    print("\n" + "="*60)
    print("🔍 TESTING: Are signals ACTUALLY being delivered?")
    print("="*60)
    
    async with await WorkflowEnvironment.start_local() as env:
        client = env.client
        
        # Set the test host for the activity to connect to
        import os
        # Local test server typically runs on a dynamic port
        # The client already knows how to connect, so we can extract the address from it
        os.environ["TEMPORAL_TEST_HOST"] = client.service_client.config.target_host
        
        # STEP 1: Start receiver on plain worker (no persistence interceptors)
        print("\n1. Starting signal receiver workflow...")
        receiver_worker = Worker(
            client=client,
            task_queue="receiver-queue",
            workflows=[SignalReceiverWorkflow],
            activities=[]
        )
        
        async with receiver_worker:
            # Start the receiver workflow FIRST
            receiver_handle = await client.start_workflow(
                SignalReceiverWorkflow.run,
                id="signal-receiver-workflow",
                task_queue="receiver-queue"
            )
            print("   ✓ Receiver workflow started and waiting for signals")
            
            # STEP 2: Start producer with persistence interceptors
            print("\n2. Starting signal producer with persistence interceptors...")
            producer_worker = create_persistence_enabled_worker(
                client=client,
                task_queue="producer-queue",
                workflows=[SignalProducerWorkflow],
                activities=[test_activity],
                service_domain="test-domain",
                persistence_workflow_id="signal-receiver-workflow",  # Should signal the receiver
                enable_entity_detection=True,
                enable_lifecycle_tracking=True
            )
            
            async with producer_worker:
                print("   ✓ Producer worker started with persistence interceptors")
                
                # STEP 3: Run producer workflow
                print("\n3. Running producer workflow that should trigger signals...")
                producer_handle = await client.start_workflow(
                    SignalProducerWorkflow.run,
                    "signaling-test",
                    id="signal-producer-workflow",
                    task_queue="producer-queue"
                )
                
                producer_result = await producer_handle.result()
                print(f"   ✓ Producer completed with result containing {len(producer_result.get('items', []))} items")
                
                # STEP 4: Wait for signals to be processed
                print("\n4. Waiting for signals to be delivered...")
                await asyncio.sleep(2)  # Give time for async signal delivery
                
                # STEP 5: Check what the receiver got
                print("\n5. Checking what signals were actually received...")
                await receiver_handle.signal("complete")
                receiver_result = await receiver_handle.result()
                
                print("\n" + "="*60)
                print("📊 RESULTS:")
                print("="*60)
                print(f"Total signals received: {receiver_result['total_signals']}")
                print(f"Signal types: {receiver_result['signal_types']}")
                print(f"Has entity signals: {receiver_result['has_entities']}")
                print(f"Has lifecycle signals: {receiver_result['has_lifecycle']}")
                
                if receiver_result['total_signals'] > 0:
                    print("\n✅ SUCCESS: Signals ARE being delivered!")
                    print(f"   - Received {receiver_result['total_signals']} signals")
                    if receiver_result['has_entities']:
                        print("   - Entity detection and signaling works")
                    if receiver_result['has_lifecycle']:
                        print("   - Lifecycle tracking and signaling works")
                    return True
                else:
                    print("\n❌ FAILURE: NO signals were delivered!")
                    print("   - The interceptor is catching and hiding errors")
                    print("   - Signals are NOT actually being sent")
                    print("   - This is treating errors as successes!")
                    return False


if __name__ == "__main__":
    try:
        result = asyncio.run(test_actual_signaling())
        if result:
            print("\n✅ SIGNALING IS WORKING!")
            sys.exit(0)
        else:
            print("\n❌ SIGNALING IS NOT WORKING - ERRORS ARE BEING HIDDEN!")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED WITH ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)