#!/usr/bin/env python3
"""Final test to verify end-to-end persistence to production tables."""
import asyncio
import sys
import os
import time
import uuid
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio.worker import Worker
from temporalio import workflow
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow
from core.base_worker import create_persistence_enabled_worker


@workflow.defn
class SimpleTestWorkflow:
    """Simple workflow that returns entities for persistence."""
    
    @workflow.run
    async def run(self, tenant_id: str, flow_id: str) -> dict:
        """Return test data with entities matching production schema."""
        workflow_info = workflow.info()
        
        # Generate deterministic UUIDs for all IDs using workflow utilities
        item_id = workflow.uuid4()
        doc_id = workflow.uuid4()
        field_id = workflow.uuid4()
        flow_execution_id = workflow.uuid4()
        
        return {
            "status": "success",
            "items": [
                {
                    "id": item_id,
                    "tenantId": tenant_id,
                    "flowExecutionId": flow_execution_id,
                    "externalId": f"ext-{workflow_info.workflow_id}",
                    "type": "test-item",
                    "status": "pending",
                    "data": {"test": "data"}
                }
            ],
            "documents": [
                {
                    "id": doc_id,
                    "itemId": item_id,
                    "tenantId": tenant_id,
                    "flowExecutionId": flow_execution_id,
                    "type": "pdf",
                    "name": f"document-{workflow_info.workflow_id}.pdf",
                    "status": "uploaded"
                }
            ],
            "fields": [
                {
                    "id": field_id,
                    "documentId": doc_id,
                    "tenantId": tenant_id,
                    "key": "test_field",
                    "value": {"data": "test value"},
                    "type": "text"
                }
            ]
        }


async def run_test():
    print("\n" + "="*70)
    print("🧪 FINAL PERSISTENCE TEST")
    print("="*70)
    
    client = await Client.connect("localhost:7233")
    
    # Use UUID workflow IDs to match database requirements
    persistence_id = str(uuid.uuid4())
    test_id = str(uuid.uuid4())
    
    # Get seeded tenant and flow data from database
    import psycopg2
    conn = psycopg2.connect(
        host="127.0.0.1",
        port=9500,
        database="core",
        user="2w9a6",
        password="local"
    )
    cursor = conn.cursor()
    
    # Get the specific test flow created by the seeder (which has valid foreign keys)
    cursor.execute("SELECT id, tenant_id FROM workflows.flows WHERE name = 'test-persistence-flow' LIMIT 1")
    flow_result = cursor.fetchone()
    if not flow_result:
        raise Exception("No flows found in database. Run database seeding first.")
    flow_id, tenant_id = flow_result
    
    cursor.close()
    conn.close()
    
    print(f"📋 Using seeded test data: tenant={tenant_id}, flow={flow_id}")
    
    print(f"\n1. Starting PersistenceWorkflow: {persistence_id}")
    
    # Start persistence workflow
    persistence_worker = Worker(
        client=client,
        task_queue="persistence-queue",
        workflows=[PersistenceWorkflow]
    )
    
    # Create test worker with interceptors
    print("\n2. Creating test worker with persistence interceptors...")
    test_worker = create_persistence_enabled_worker(
        client=client,
        task_queue="final-test-queue",
        workflows=[SimpleTestWorkflow],
        activities=[],
        service_domain="final-test",
        persistence_workflow_id=persistence_id,
        persistence_workflow_class="PersistenceWorkflow",
        persistence_workflow_task_queue="persistence-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    async with persistence_worker, test_worker:
        print("   ✓ Workers started")
        
        # Start persistence workflow
        persistence_handle = await client.start_workflow(
            PersistenceWorkflow.run,
            id=persistence_id,
            task_queue="persistence-queue"
        )
        print(f"   ✓ PersistenceWorkflow started: {persistence_id}")
        
        await asyncio.sleep(2)
        
        # Run test workflow  
        print(f"\n3. Running test workflow: {test_id}")
        test_handle = await client.start_workflow(
            SimpleTestWorkflow.run,
            args=[tenant_id, flow_id],
            id=test_id,
            task_queue="final-test-queue"
        )
        
        result = await test_handle.result()
        print(f"   ✓ Test workflow completed")
        print(f"   - Entities detected: {len(result.get('items', [])) + len(result.get('documents', [])) + len(result.get('fields', []))}")
        
        # Wait for persistence
        print("\n4. Waiting for persistence activities...")
        await asyncio.sleep(5)
        
        # Check database
        print("\n5. Checking production tables...")
        import psycopg2
        from psycopg2.extras import RealDictCursor
        
        conn = psycopg2.connect(
            host="127.0.0.1",
            port=9500,
            database="core",
            user="2w9a6",
            password="local"
        )
        cursor = conn.cursor(cursor_factory=RealDictCursor)
        
        # Check tables
        cursor.execute("SELECT COUNT(*) as count FROM workflows.work_items WHERE created_at > NOW() - INTERVAL '1 minute'")
        work_items = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM workflows.documents WHERE created_at > NOW() - INTERVAL '1 minute'")
        documents = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM workflows.fields WHERE created_at > NOW() - INTERVAL '1 minute'")
        fields = cursor.fetchone()['count']
        
        cursor.close()
        conn.close()
        
        print("\n" + "="*70)
        print("📊 RESULTS:")
        print("="*70)
        print(f"work_items table: {work_items} records")
        print(f"documents table: {documents} records")
        print(f"fields table: {fields} records")
        
        # Clean up the persistence workflow
        print("\n6. Cleaning up PersistenceWorkflow...")
        try:
            await persistence_handle.signal("shutdown")
            await persistence_handle.terminate()
            print("   ✓ PersistenceWorkflow terminated")
        except Exception as e:
            print(f"   ⚠ Could not terminate workflow: {e}")
        
        if work_items > 0 or documents > 0 or fields > 0:
            print("\n✅ SUCCESS - Data persisted to production tables!")
            return True
        else:
            print("\n❌ FAILED - No data in production tables")
            print("\nChecking TypeScript worker logs...")
            return False


if __name__ == "__main__":
    result = asyncio.run(run_test())
    sys.exit(0 if result else 1)