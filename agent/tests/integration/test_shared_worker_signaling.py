#!/usr/bin/env python3
"""
Test that demonstrates working signaling by using a shared worker for both workflow.
This avoids the cross-worker signaling issue in test environments.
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
async def process_item(name: str) -> str:
    """Simple test activity."""
    return f"Processed: {name}"


@workflow.defn
class EntityProducerWorkflow:
    """Workflow that produces entities."""
    
    @workflow.run
    async def run(self, item_name: str) -> dict:
        """Process item and return entities."""
        
        # Execute activity
        result = await workflow.execute_activity(
            process_item,
            args=[item_name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"process_item_{item_name}"
        )
        
        # Return data with entities
        return {
            "activity_result": result,
            "items": [
                {"id": f"item-{item_name}", "name": item_name},
                {"id": f"item-{item_name}-copy", "name": f"{item_name}_copy"}
            ],
            "documents": [
                {"id": f"doc-{item_name}", "title": f"Document for {item_name}"}
            ],
            "fields": [
                {"id": f"field-{item_name}", "key": "status", "value": "complete"}
            ]
        }


@workflow.defn
class PersistenceCollectorWorkflow:
    """The actual collector workflow that receives persistence signals."""
    
    def __init__(self):
        self.entity_batches = []
        self.lifecycle_events = []
        self.waiting = True
    
    @workflow.run
    async def run(self) -> dict:
        """Collect signals and return results."""
        # Wait for signals for up to 5 seconds
        await workflow.wait_condition(
            lambda: not self.waiting,
            timeout=timedelta(seconds=5)
        )
        
        # Return collected data
        total_entities = sum(len(batch.get("entities", [])) for batch in self.entity_batches)
        
        return {
            "entity_batches": len(self.entity_batches),
            "lifecycle_events": len(self.lifecycle_events),
            "total_entities": total_entities,
            "signals_received": True if self.entity_batches or self.lifecycle_events else False
        }
    
    @workflow.signal
    async def persist_entities(self, data: dict) -> None:
        """Receive entity persistence signals."""
        print(f"COLLECTOR: Received entity batch with {len(data.get('entities', []))} entities")
        self.entity_batches.append(data)
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Receive lifecycle tracking signals."""
        print(f"COLLECTOR: Received lifecycle event: {data.get('event_type')}")
        self.lifecycle_events.append(data)
    
    @workflow.signal
    async def complete(self) -> None:
        """Mark collection as complete."""
        self.waiting = False


async def test_shared_worker_signaling():
    """Test signaling using a shared worker to avoid cross-worker issues."""
    
    print("\n" + "="*60)
    print("🔍 TESTING: Shared worker signaling approach")
    print("="*60)
    
    async with await WorkflowEnvironment.start_local() as env:
        client = env.client
        
        # APPROACH: Use a single persistence-enabled worker for BOTH workflows
        # This avoids the cross-worker signaling issue entirely
        print("\n1. Creating single persistence-enabled worker for both workflow...")
        
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="shared-queue",
            workflows=[EntityProducerWorkflow, PersistenceCollectorWorkflow],
            activities=[process_item],
            service_domain="test-domain",
            persistence_workflow_id="persistence-collector",
            persistence_workflow_class="PersistenceCollectorWorkflow",
            persistence_workflow_task_queue="shared-queue",  # Same queue!
            enable_entity_detection=True,
            enable_lifecycle_tracking=True
        )
        
        async with worker:
            print("   ✓ Worker started with both workflows")
            
            # Start the collector workflow FIRST
            print("\n2. Starting collector workflow...")
            collector_handle = await client.start_workflow(
                PersistenceCollectorWorkflow.run,
                id="persistence-collector",
                task_queue="shared-queue"
            )
            print("   ✓ Collector workflow started")
            
            # Give it a moment to be ready
            await asyncio.sleep(0.5)
            
            # Now run the entity producer
            print("\n3. Running entity producer workflow...")
            producer_handle = await client.start_workflow(
                EntityProducerWorkflow.run,
                "test-item",
                id="entity-producer",
                task_queue="shared-queue"
            )
            
            producer_result = await producer_handle.result()
            print(f"   ✓ Producer completed: {producer_result}")
            
            # Give signals time to process
            print("\n4. Waiting for signal processing...")
            await asyncio.sleep(1)
            
            # Complete and check collector
            print("\n5. Completing collector and checking results...")
            await collector_handle.signal("complete")
            collector_result = await collector_handle.result()
            
            print("\n" + "="*60)
            print("📊 RESULTS:")
            print("="*60)
            print(f"Entity batches received: {collector_result['entity_batches']}")
            print(f"Lifecycle events received: {collector_result['lifecycle_events']}")
            print(f"Total entities collected: {collector_result['total_entities']}")
            print(f"Signals received: {collector_result['signals_received']}")
            
            if collector_result['signals_received']:
                print("\n✅ SUCCESS: Signaling works with shared worker approach!")
                print("   - Both workflows run on the same worker")
                print("   - Avoids cross-worker signaling issues")
                print("   - Persistence interceptors work correctly")
                return True
            else:
                print("\n❌ FAILURE: No signals received even with shared worker!")
                return False


if __name__ == "__main__":
    try:
        result = asyncio.run(test_shared_worker_signaling())
        if result:
            print("\n✅ SHARED WORKER APPROACH WORKS!")
            sys.exit(0)
        else:
            print("\n❌ SHARED WORKER APPROACH FAILED!")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED WITH ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)