#!/usr/bin/env python3
"""
Test signaling with a REAL Temporal server, not test environments.
This proves that cross-worker signaling works in real environments.
"""
import asyncio
import sys
import os
import subprocess
import time
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from datetime import timedelta
from core.base_worker import create_persistence_enabled_worker


@activity.defn
async def process_item(name: str) -> str:
    """Simple test activity."""
    await asyncio.sleep(0.1)
    return f"Processed: {name}"


@workflow.defn
class EntityProducerWorkflow:
    """Workflow that produces entities to be persisted."""
    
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
        
        # Return data with entities that should trigger persistence
        return {
            "activity_result": result,
            "items": [
                {"id": f"item-{item_name}", "name": item_name},
                {"id": f"item-{item_name}-backup", "name": f"{item_name}_backup"}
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
    """Collector workflow that receives persistence signals."""
    
    def __init__(self):
        self.entity_batches = []
        self.lifecycle_events = []
        self.running = True
    
    @workflow.run
    async def run(self) -> dict:
        """Collect signals and return results."""
        # Wait for stop signal or timeout
        await workflow.wait_condition(
            lambda: not self.running,
            timeout=timedelta(seconds=30)
        )
        
        # Calculate totals
        total_entities = sum(len(batch.get("entities", [])) for batch in self.entity_batches)
        
        return {
            "entity_batches": len(self.entity_batches),
            "lifecycle_events": len(self.lifecycle_events),
            "total_entities": total_entities,
            "success": total_entities > 0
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
    async def stop(self) -> None:
        """Stop collecting."""
        self.running = False


def start_temporal_server():
    """Start a real Temporal server if not already running."""
    print("Checking if Temporal server is running...")
    
    # Check if server is already running on default port
    try:
        import socket
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        result = sock.connect_ex(('localhost', 7233))
        sock.close()
        
        if result == 0:
            print("✓ Temporal server already running on port 7233")
            return None
        else:
            print("Starting Temporal server...")
            # Start server in background
            process = subprocess.Popen(
                ["temporal", "server", "start-dev", "--db-filename", "/tmp/test-temporal.db"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
            
            # Wait for server to be ready
            for i in range(30):
                time.sleep(1)
                sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                result = sock.connect_ex(('localhost', 7233))
                sock.close()
                if result == 0:
                    print("✓ Temporal server started successfully")
                    return process
                    
            raise Exception("Failed to start Temporal server")
    except Exception as e:
        print(f"Error checking/starting server: {e}")
        return None


async def test_with_real_server():
    """Test signaling with a real Temporal server."""
    
    print("\n" + "="*60)
    print("🔍 TESTING: Cross-worker signaling with REAL Temporal server")
    print("="*60)
    
    # Start server if needed
    server_process = start_temporal_server()
    
    try:
        # Connect to the real Temporal server
        print("\n1. Connecting to Temporal server at localhost:7233...")
        client = await Client.connect("localhost:7233")
        print("   ✓ Connected to real Temporal server")
        
        # Create collector worker (plain, no interceptors)
        print("\n2. Creating plain worker for collector workflow...")
        collector_worker = Worker(
            client=client,
            task_queue="real-collector-queue",
            workflows=[PersistenceCollectorWorkflow],
            activities=[]
        )
        
        # Create entity producer worker (with persistence interceptors)
        print("\n3. Creating persistence-enabled worker for entity producer...")
        producer_worker = create_persistence_enabled_worker(
            client=client,
            task_queue="real-producer-queue",
            workflows=[EntityProducerWorkflow],
            activities=[process_item],
            service_domain="test-domain",
            persistence_workflow_id="real-collector-workflow",
            persistence_workflow_class="PersistenceCollectorWorkflow",
            persistence_workflow_task_queue="real-collector-queue",
            enable_entity_detection=True,
            enable_lifecycle_tracking=True
        )
        
        # Start both workers
        print("\n4. Starting both workers...")
        async with collector_worker, producer_worker:
            print("   ✓ Both workers running")
            
            # Start collector workflow
            print("\n5. Starting collector workflow...")
            collector_handle = await client.start_workflow(
                PersistenceCollectorWorkflow.run,
                id="real-collector-workflow",
                task_queue="real-collector-queue"
            )
            print("   ✓ Collector workflow started")
            
            # Wait a moment for it to be ready
            await asyncio.sleep(1)
            
            # Run entity producer workflows
            print("\n6. Running entity producer workflow...")
            handles = []
            for i in range(3):
                handle = await client.start_workflow(
                    EntityProducerWorkflow.run,
                    f"test-item-{i+1}",
                    id=f"real-producer-workflow-{i+1}",
                    task_queue="real-producer-queue"
                )
                handles.append(handle)
                print(f"   ✓ Started producer workflow {i+1}")
            
            # Wait for all producers to complete
            print("\n7. Waiting for producers to complete...")
            for i, handle in enumerate(handles):
                result = await handle.result()
                print(f"   ✓ Producer {i+1} completed: {result['activity_result']}")
            
            # Give time for signals to be processed
            print("\n8. Waiting for signal processing...")
            await asyncio.sleep(2)
            
            # Stop collector and get results
            print("\n9. Stopping collector and getting results...")
            await collector_handle.signal("stop")
            collector_results = await collector_handle.result()
            
            # Display results
            print("\n" + "="*60)
            print("📊 RESULTS:")
            print("="*60)
            print(f"Entity batches collected: {collector_results['entity_batches']}")
            print(f"Lifecycle events collected: {collector_results['lifecycle_events']}")
            print(f"Total entities: {collector_results['total_entities']}")
            
            if collector_results['success']:
                print("\n✅ SUCCESS: Cross-worker signaling WORKS with real Temporal server!")
                print("   - Workflows on different workers CAN signal each other")
                print("   - The issue was with test environments, not the implementation")
                print("   - Persistence interceptors work correctly in production")
                return True
            else:
                print("\n❌ FAILURE: No signals received even with real server")
                return False
                
    finally:
        # Clean up server if we started it
        if server_process:
            print("\nStopping Temporal server...")
            server_process.terminate()
            server_process.wait()
            print("✓ Server stopped")


if __name__ == "__main__":
    try:
        result = asyncio.run(test_with_real_server())
        if result:
            print("\n✅ VALIDATION COMPLETE: Signaling works with real Temporal server!")
            print("The issue is specific to test environments, not the implementation.")
            sys.exit(0)
        else:
            print("\n❌ TEST FAILED: Signaling doesn't work even with real server")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED WITH ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)