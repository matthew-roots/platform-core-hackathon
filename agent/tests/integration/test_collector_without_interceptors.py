#!/usr/bin/env python3
"""
Test that demonstrates the correct approach: 
Collector workflow should run WITHOUT persistence interceptors.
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
async def process_data(name: str) -> str:
    """Simple test activity."""
    return f"Processed: {name}"


@workflow.defn
class DataProcessingWorkflow:
    """Workflow that produces entities and needs persistence."""
    
    @workflow.run
    async def run(self, data_name: str) -> dict:
        """Process data and return entities."""
        
        # Execute activity
        result = await workflow.execute_activity(
            process_data,
            args=[data_name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"process_data_{data_name}"
        )
        
        # Return data with entities that should be persisted
        return {
            "activity_result": result,
            "items": [
                {"id": f"item-{data_name}", "name": data_name, "type": "primary"},
                {"id": f"item-{data_name}-2", "name": f"{data_name}_secondary", "type": "secondary"}
            ],
            "documents": [
                {"id": f"doc-{data_name}", "title": f"Document: {data_name}", "pages": 10}
            ],
            "fields": [
                {"id": f"field-status-{data_name}", "key": "status", "value": "processed"},
                {"id": f"field-count-{data_name}", "key": "count", "value": "2"}
            ]
        }


@workflow.defn
class CollectorWorkflow:
    """Collector workflow that MUST run WITHOUT persistence interceptors."""
    
    def __init__(self):
        self.entity_batches = []
        self.lifecycle_events = []
        self.is_running = True
    
    @workflow.run
    async def run(self) -> dict:
        """Collect signals and return results."""
        # Wait for completion signal or timeout
        await workflow.wait_condition(
            lambda: not self.is_running,
            timeout=timedelta(seconds=10)
        )
        
        # Analyze collected data
        total_entities = sum(len(batch.get("entities", [])) for batch in self.entity_batches)
        entity_breakdown = {}
        
        for batch in self.entity_batches:
            for entity in batch.get("entities", []):
                entity_type = entity.get("type", "unknown")
                entity_breakdown[entity_type] = entity_breakdown.get(entity_type, 0) + 1
        
        lifecycle_types = {}
        for event in self.lifecycle_events:
            event_type = event.get("event_type", "unknown")
            lifecycle_types[event_type] = lifecycle_types.get(event_type, 0) + 1
        
        return {
            "status": "success",
            "entity_batch_count": len(self.entity_batches),
            "lifecycle_event_count": len(self.lifecycle_events),
            "total_entities": total_entities,
            "entity_breakdown": entity_breakdown,
            "lifecycle_types": lifecycle_types,
            "collected_successfully": total_entities > 0
        }
    
    @workflow.signal
    async def persist_entities(self, data: dict) -> None:
        """Receive entity persistence signals."""
        entities = data.get("entities", [])
        print(f"COLLECTOR: Received entity batch with {len(entities)} entities")
        self.entity_batches.append(data)
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Receive lifecycle tracking signals."""
        event_type = data.get("event_type", "unknown")
        print(f"COLLECTOR: Received lifecycle event: {event_type}")
        self.lifecycle_events.append(data)
    
    @workflow.signal
    async def stop_collecting(self) -> None:
        """Stop collecting and return results."""
        self.is_running = False


async def test_collector_without_interceptors():
    """Test the correct approach: collector without interceptors, producer with interceptors."""
    
    print("\n" + "="*60)
    print("🔍 TESTING: Collector WITHOUT interceptors approach")
    print("="*60)
    
    async with await WorkflowEnvironment.start_local() as env:
        client = env.client
        
        # STEP 1: Create PLAIN worker for collector (NO persistence interceptors)
        print("\n1. Creating PLAIN worker for collector workflow...")
        print("   (No persistence interceptors - avoids circular dependency)")
        
        collector_worker = Worker(
            client=client,
            task_queue="collector-queue",
            workflows=[CollectorWorkflow],
            activities=[]  # Collector doesn't need activities
        )
        
        async with collector_worker:
            print("   ✓ Plain collector worker started")
            
            # STEP 2: Start collector workflow
            print("\n2. Starting collector workflow...")
            collector_handle = await client.start_workflow(
                CollectorWorkflow.run,
                id="collector-workflow",
                task_queue="collector-queue"
            )
            print("   ✓ Collector workflow started and waiting for signals")
            
            # Give collector time to initialize
            await asyncio.sleep(0.5)
            
            # STEP 3: Create persistence-enabled worker for data processing
            print("\n3. Creating persistence-enabled worker for data processing...")
            print("   (This worker HAS persistence interceptors)")
            
            data_worker = create_persistence_enabled_worker(
                client=client,
                task_queue="data-queue",
                workflows=[DataProcessingWorkflow],
                activities=[process_data],
                service_domain="data-processing",
                persistence_workflow_id="collector-workflow",  # Signal the collector
                persistence_workflow_class="CollectorWorkflow",
                persistence_workflow_task_queue="collector-queue",
                enable_entity_detection=True,
                enable_lifecycle_tracking=True
            )
            
            async with data_worker:
                print("   ✓ Persistence-enabled data worker started")
                
                # STEP 4: Run data processing workflows
                print("\n4. Running data processing workflow...")
                
                # Run multiple workflows to generate more data
                handles = []
                for i in range(3):
                    handle = await client.start_workflow(
                        DataProcessingWorkflow.run,
                        f"dataset-{i+1}",
                        id=f"data-workflow-{i+1}",
                        task_queue="data-queue"
                    )
                    handles.append(handle)
                    print(f"   ✓ Started data workflow {i+1}")
                
                # Wait for all to complete
                results = []
                for i, handle in enumerate(handles):
                    result = await handle.result()
                    results.append(result)
                    print(f"   ✓ Data workflow {i+1} completed")
                
                # STEP 5: Give time for signals to process
                print("\n5. Waiting for signal delivery...")
                await asyncio.sleep(2)
                
                # STEP 6: Stop collector and get results
                print("\n6. Stopping collector and getting results...")
                await collector_handle.signal("stop_collecting")
                collector_results = await collector_handle.result()
                
                # STEP 7: Analyze results
                print("\n" + "="*60)
                print("📊 RESULTS:")
                print("="*60)
                print(f"Status: {collector_results['status']}")
                print(f"Entity batches collected: {collector_results['entity_batch_count']}")
                print(f"Lifecycle events collected: {collector_results['lifecycle_event_count']}")
                print(f"Total entities: {collector_results['total_entities']}")
                print(f"Entity breakdown: {collector_results['entity_breakdown']}")
                print(f"Lifecycle types: {collector_results['lifecycle_types']}")
                
                if collector_results['collected_successfully']:
                    print("\n✅ SUCCESS: Signaling works correctly!")
                    print("   Key insights:")
                    print("   - Collector runs WITHOUT persistence interceptors")
                    print("   - Data processors run WITH persistence interceptors")
                    print("   - No circular dependencies")
                    print("   - Signals are delivered successfully")
                    return True
                else:
                    print("\n❌ FAILURE: No data collected!")
                    print("   - Check if signals are being sent")
                    print("   - Check if workflow IDs match")
                    return False


if __name__ == "__main__":
    try:
        result = asyncio.run(test_collector_without_interceptors())
        if result:
            print("\n✅ CORRECT ARCHITECTURE VALIDATED!")
            print("Solution: Collector workflows must run WITHOUT persistence interceptors")
            sys.exit(0)
        else:
            print("\n❌ TEST FAILED - SIGNALS NOT WORKING")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED WITH ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)