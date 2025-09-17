#!/usr/bin/env python3
"""
Test that demonstrates entity collection working with signal-with-start pattern.
"""
import asyncio
import sys
import os
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.testing import WorkflowEnvironment
from temporalio import workflow, activity
from temporalio.client import Client
from datetime import timedelta
from core.base_worker import create_persistence_enabled_worker
from temporalio.worker import Worker


@activity.defn
async def process_document(name: str) -> str:
    """Simulate document processing."""
    await asyncio.sleep(0.1)
    return f"Processed: {name}"


@workflow.defn
class EntityProducingWorkflow:
    """Workflow that produces the entities we want to collect."""
    
    @workflow.run
    async def run(self, document_name: str) -> dict:
        """Process document and return entities."""
        
        # Execute activity to simulate work
        result = await workflow.execute_activity(
            process_document,
            args=[document_name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"process_document_{document_name}"
        )
        
        # Return data structure with entities at different nesting levels
        return {
            "status": "complete",
            "processing_result": result,
            
            # Top-level entities
            "items": [
                {"id": f"item-{document_name}", "type": "document", "name": document_name},
                {"id": f"item-{document_name}-backup", "type": "backup", "name": f"{document_name}_backup"}
            ],
            
            "documents": [
                {
                    "id": f"doc-{document_name}",
                    "title": f"Document: {document_name}",
                    "content": "Sample content",
                    # Nested fields in documents
                    "fields": [
                        {"id": f"field-title-{document_name}", "key": "title", "value": f"Document: {document_name}"},
                        {"id": f"field-type-{document_name}", "key": "type", "value": "pdf"}
                    ]
                }
            ],
            
            # Fields at top level
            "fields": [
                {"id": f"field-status-{document_name}", "key": "status", "value": "complete"},
                {"id": f"field-timestamp-{document_name}", "key": "timestamp", "value": "2024-01-01T00:00:00Z"}
            ]
        }


@workflow.defn
class EntityCollectorWorkflow:
    """Collector workflow that runs on a PLAIN worker without persistence interceptors."""
    
    def __init__(self):
        self.entity_batches = []
        self.lifecycle_events = []
        self.done = False
    
    @workflow.run
    async def run(self) -> dict:
        """Collect signals and return results."""
        await workflow.wait_condition(lambda: self.done)
        
        # Analyze collected entities
        total_entities = sum(len(batch.get("entities", [])) for batch in self.entity_batches)
        entity_types = {}
        
        for batch in self.entity_batches:
            for entity in batch.get("entities", []):
                entity_type = entity.get("type", "unknown")
                entity_types[entity_type] = entity_types.get(entity_type, 0) + 1
        
        return {
            "entity_batches": len(self.entity_batches),
            "lifecycle_events": len(self.lifecycle_events),
            "total_entities": total_entities,
            "entity_types": entity_types,
            "first_batch": self.entity_batches[0] if self.entity_batches else None
        }
    
    @workflow.signal
    async def persist_entities(self, data: dict) -> None:
        """Collect entity batches."""
        print(f"COLLECTOR: Received entity batch with {len(data.get('entities', []))} entities")
        self.entity_batches.append(data)
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Collect lifecycle events."""
        print(f"COLLECTOR: Received lifecycle event: {data.get('event_type')}")
        self.lifecycle_events.append(data)
    
    @workflow.signal
    async def complete(self) -> None:
        """Signal completion."""
        self.done = True


async def test_entity_collection():
    """Test that entities are actually collected via signals."""
    print("1. Starting local (non-time-skipping) environment...")
    async with await WorkflowEnvironment.start_local() as env:
        client = env.client
        print(f"2. Got client: {type(client)}")
        
        # Set the test host for the activity to connect to
        import os
        # Local test server typically runs on a dynamic port
        # The client already knows how to connect, so we can extract the address from it
        os.environ["TEMPORAL_TEST_HOST"] = client.service_client.config.target_host
        
        # FIRST: Start the collector workflow before creating workers
        print("3. Creating plain worker for collector workflow...")
        collector_worker = Worker(
            client=client,
            task_queue="collector-queue",
            workflows=[EntityCollectorWorkflow],
            activities=[]  # No activities needed
        )
        print(f"4. Created plain collector worker: {type(collector_worker)}")
        
        # Start collector worker and workflow FIRST
        print("5. Starting collector worker...")
        async with collector_worker:
            print("6. Collector worker started, starting collector workflow...")
            collector_handle = await client.start_workflow(
                EntityCollectorWorkflow.run,
                id="entity-collector-workflow",
                task_queue="collector-queue"
            )
            print("7. Collector workflow started and running")
            
            # Now create and start the entity-producing worker
            print("8. Creating persistence-enabled worker for entity-producing workflow...")
            entity_worker = create_persistence_enabled_worker(
                client=client,
                task_queue="entity-queue",
                workflows=[EntityProducingWorkflow],
                activities=[process_document],
                service_domain="entity-domain",
                persistence_workflow_id="entity-collector-workflow",
                enable_entity_detection=True,
                enable_lifecycle_tracking=True,
            )
            print(f"9. Created persistence-enabled worker: {type(entity_worker)}")
            
            print("10. Starting entity worker...")
            async with entity_worker:
                print("11. Both workers are running!")
            
                # Run the entity-producing workflow
                print("12. Starting entity-producing workflow...")
                entity_handle = await client.start_workflow(
                    EntityProducingWorkflow.run,
                    "test-document",
                    id="entity-test-workflow",
                    task_queue="entity-queue",  # Entity workflow runs on persistence-enabled worker
                )
                print("13. Entity workflow started")
                
                # Wait for entity workflow to complete
                result = await entity_handle.result()
                print(f"14. Entity workflow completed with result: {result}")
                
                # Give time for persistence signals to be sent
                print("15. Waiting for signals to be processed...")
                await asyncio.sleep(1.0)  # Longer wait to ensure signals are processed
                
                # Complete collector and get results
                print("16. Completing collector workflow...")
                await collector_handle.signal("complete")
                collector_results = await collector_handle.result()
                
                print(f"17. Collector results: {collector_results}")
                
                # Verify that entities were actually collected
                assert collector_results["entity_batches"] > 0, f"No entity batches received! Got: {collector_results}"
                assert collector_results["total_entities"] > 0, f"No entities collected! Got: {collector_results}"
                assert collector_results["lifecycle_events"] > 0, f"No lifecycle events received! Got: {collector_results}"
                
                print(f"18. SUCCESS! Collected {collector_results['entity_batches']} batches with {collector_results['total_entities']} total entities")
                print(f"    Entity types: {collector_results['entity_types']}")
                print(f"    Lifecycle events: {collector_results['lifecycle_events']}")
                
                return True


if __name__ == "__main__":
    try:
        result = asyncio.run(test_entity_collection())
        print("🎉 TEST PASSED: Entity collection working!")
        sys.exit(0 if result else 1)
    except Exception as e:
        print(f"❌ TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)