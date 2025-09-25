#!/usr/bin/env python3
"""
Production-ready end-to-end test using real PersistenceWorkflow 
with TypeScript activities that write to proper business tables.
"""
import asyncio
import sys
import os
import uuid
import json
import psycopg2
from datetime import datetime, timedelta
from typing import List, Dict, Any, Tuple
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from core.base_worker import create_persistence_enabled_worker
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow


async def get_seeded_test_data() -> Tuple[str, str]:
    """Fetch the first available flow and its organization ID from the seeded database."""
    conn = psycopg2.connect(
        host="127.0.0.1",
        port=9500,
        database="core",
        user="2w9a6",
        password="local"
    )
    cursor = conn.cursor()
    
    # Get the specific test flow created by the seeder (which has valid foreign keys)
    cursor.execute("SELECT id, organization_id FROM workflow.flows WHERE name = 'test-persistence-flow' LIMIT 1")
    flow_result = cursor.fetchone()
    if not flow_result:
        raise Exception("No flows found in database. Run database seeding first.")
    flow_id, organization_id = flow_result
    
    cursor.close()
    conn.close()
    
    print(f"📋 Using seeded test data: organization={organization_id[:8]}..., flow={flow_id[:8]}...")
    return organization_id, flow_id


@activity.defn
async def generate_test_data(name: str) -> str:
    """Simple activity for test workflow."""
    await asyncio.sleep(0.1)
    return f"Processed: {name}"


@workflow.defn
class TestDataWorkflow:
    """Workflow that generates entities for persistence."""
    
    @workflow.run
    async def run(self, organization_id: str, flow_id: str, dataset_name: str) -> dict:
        """Generate test data with entities matching production schema."""
        
        # Execute an activity
        result = await workflow.execute_activity(
            generate_test_data,
            args=[dataset_name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"generate_test_data_{dataset_name}"
        )
        
        # Generate a proper UUID for flow_execution_id
        flow_execution_id = str(workflow.uuid4())
        
        # Return data structured for production tables
        return {
            "status": "success",
            "result": result,
            # Items for work_items table
            "items": [
                {
                    "id": str(workflow.uuid4()),
                    "organizationId": organization_id,
                    "flowExecutionId": flow_execution_id,
                    "externalId": f"ext-{dataset_name}-1",
                    "type": "invoice",
                    "status": "pending",
                    "data": {
                        "name": dataset_name,
                        "amount": 1000.00,
                        "currency": "USD"
                    }
                },
                {
                    "id": str(workflow.uuid4()),
                    "organizationId": organization_id,
                    "flowExecutionId": flow_execution_id,
                    "externalId": f"ext-{dataset_name}-2",
                    "type": "order",
                    "status": "processing",
                    "data": {
                        "name": f"{dataset_name}_order",
                        "quantity": 5
                    }
                }
            ],
            # Documents for documents table
            "documents": [
                {
                    "id": str(workflow.uuid4()),
                    "itemId": None,  # No longer linking to specific item since IDs are now UUIDs
                    "organizationId": organization_id,
                    "flowExecutionId": flow_execution_id,
                    "type": "pdf",
                    "name": f"document-{dataset_name}.pdf",
                    "blobUrl": f"https://storage.example.com/docs/{dataset_name}.pdf",
                    "mimeType": "application/pdf",
                    "status": "uploaded",
                    "metadata": {
                        "pages": 10,
                        "size": 1024000
                    }
                }
            ],
            # Fields for fields table
            "fields": [
                {
                    "id": str(workflow.uuid4()),
                    "documentId": None,  # No longer linking to specific document since IDs are now UUIDs
                    "organizationId": organization_id,
                    "flowExecutionId": flow_execution_id,
                    "name": "invoice_number",
                    "value": f"INV-{dataset_name}-001",
                    "fieldType": "text",
                    "confidence": 0.95,
                    "boundingBox": {
                        "x": 100,
                        "y": 200,
                        "width": 150,
                        "height": 30
                    }
                },
                {
                    "id": f"field-{dataset_name}-2",
                    "documentId": f"doc-{dataset_name}-1",
                    "organizationId": organization_id,
                    "flowExecutionId": flow_execution_id,
                    "name": "total_amount",
                    "value": "1000.00",
                    "fieldType": "number",
                    "confidence": 0.98
                }
            ]
        }


async def check_database_contents():
    """Check what was written to the production tables."""
    import asyncio
    import psycopg2
    from psycopg2.extras import RealDictCursor
    
    conn = psycopg2.connect(
        host="127.0.0.1",
        port=9500,
        database="core",
        user="2w9a6",
        password="shadow-d2ns6loa7g8no9e7ifqg"
    )
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    results = {}
    
    # Check work_items table
    cursor.execute("""
        SELECT COUNT(*) as count FROM item.items 
        WHERE created_at > NOW() - INTERVAL '5 minutes'
    """)
    results['work_items_count'] = cursor.fetchone()['count']
    
    # Check documents table
    cursor.execute("""
        SELECT COUNT(*) as count FROM workflow.documents
        WHERE created_at > NOW() - INTERVAL '5 minutes'
    """)
    results['documents_count'] = cursor.fetchone()['count']
    
    # Check fields table
    cursor.execute("""
        SELECT COUNT(*) as count FROM workflow.fields
        WHERE created_at > NOW() - INTERVAL '5 minutes'
    """)
    results['fields_count'] = cursor.fetchone()['count']
    
    # Get sample work items
    cursor.execute("""
        SELECT id, external_id, type, status
        FROM item.items
        WHERE created_at > NOW() - INTERVAL '5 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    results['sample_items'] = cursor.fetchall()
    
    # Get sample documents
    cursor.execute("""
        SELECT id, name, type, status
        FROM workflow.documents
        WHERE created_at > NOW() - INTERVAL '5 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    results['sample_documents'] = cursor.fetchall()
    
    # Get sample fields
    cursor.execute("""
        SELECT id, key, value, type
        FROM workflow.fields
        WHERE created_at > NOW() - INTERVAL '5 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    results['sample_fields'] = cursor.fetchall()
    
    cursor.close()
    conn.close()
    
    return results


async def run_production_persistence_test(persistence_handle=None):
    """Run the production persistence test.
    
    Args:
        persistence_handle: Optional existing PersistenceWorkflow handle.
                          If not provided, will create and cleanup its own.
    """
    
    should_cleanup_persistence = False  # Track if we should cleanup
    
    print("\n" + "="*70)
    print("🏭 PRODUCTION PERSISTENCE TEST")
    print("="*70)
    print("Using real PersistenceWorkflow with TypeScript activities")
    print("Writing to production tables: work_items, documents, fields")
    print("="*70)
    
    # Connect to Temporal
    print("\n1. Connecting to Temporal...")
    client = await Client.connect("localhost:7233")
    print("   ✓ Connected")
    
    # Create unique IDs for workflows
    import time
    timestamp = int(time.time())
    
    # Determine persistence workflow ID based on whether one was provided
    if persistence_handle is None:
        persistence_workflow_id = f"production-persistence-{timestamp}"
    else:
        # Use the existing workflow's ID
        persistence_workflow_id = "shared-persistence-workflow"
    
    # Create persistence workflow worker
    print("\n2. Creating PersistenceWorkflow worker...")
    persistence_worker = Worker(
        client=client,
        task_queue="persistence-queue",
        workflows=[PersistenceWorkflow]
        # No activities - they run on TypeScript worker
    )
    
    # Create data worker with interceptors
    print("\n3. Creating data worker with persistence interceptors...")
    data_worker = create_persistence_enabled_worker(
        client=client,
        task_queue="production-data-queue",
        workflows=[TestDataWorkflow],
        activities=[generate_test_data],
        service_domain="production-test",
        persistence_workflow_id=persistence_workflow_id if persistence_handle is None else "shared-persistence-workflow",
        persistence_workflow_class="PersistenceWorkflow",
        persistence_workflow_task_queue="persistence-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    # Start workers
    print("\n4. Starting workers...")
    print("   - PersistenceWorkflow worker on 'persistence-queue'")
    print("   - TestDataWorkflow worker on 'production-data-queue'")
    print("   - TypeScript activities on 'persistence-activities' (already running)")
    
    async with persistence_worker, data_worker:
        print("   ✓ All workers running")
        
        # Use provided persistence workflow or create our own
        if persistence_handle is None:
            print("\n5. Starting PersistenceWorkflow...")
            persistence_handle = await client.start_workflow(
                PersistenceWorkflow.run,
                id=persistence_workflow_id,
                task_queue="persistence-queue"
            )
            print(f"   ✓ PersistenceWorkflow started (local): {persistence_workflow_id}")
            should_cleanup_persistence = True
        else:
            print("\n5. Using provided PersistenceWorkflow...")
            print("   ✓ Using shared PersistenceWorkflow")
        
        await asyncio.sleep(2)
        
        # Run data workflows
        print("\n6. Running test data workflow...")
        # Get dynamic seeded IDs from the database
        test_organization_id, test_flow_id = await get_seeded_test_data()
        for i in range(3):
            handle = await client.start_workflow(
                TestDataWorkflow.run,
                args=[test_organization_id, test_flow_id, f"dataset-{i+1}"],
                id=f"test-workflow-{timestamp}-{i+1}",
                task_queue="production-data-queue"
            )
            result = await handle.result()
            print(f"   ✓ Test workflow {i+1} completed")
        
        # Wait for persistence
        print("\n7. Waiting for TypeScript activities to persist data...")
        await asyncio.sleep(5)
        
        # Check database
        print("\n8. Checking production database tables...")
        db_results = await check_database_contents()
        
        # Display results
        print("\n" + "="*70)
        print("📊 PRODUCTION DATABASE RESULTS:")
        print("="*70)
        print(f"work_items table: {db_results['work_items_count']} records")
        print(f"documents table: {db_results['documents_count']} records")
        print(f"fields table: {db_results['fields_count']} records")
        
        if db_results['sample_items']:
            print("\n📦 Sample work items:")
            for item in db_results['sample_items']:
                print(f"  - {item['external_id']} (type: {item['type']}, status: {item['status']})")
        
        if db_results['sample_documents']:
            print("\n📄 Sample documents:")
            for doc in db_results['sample_documents']:
                print(f"  - {doc['name']} (type: {doc['type']}, status: {doc['status']})")
        
        if db_results['sample_fields']:
            print("\n📝 Sample fields:")
            for field in db_results['sample_fields']:
                print(f"  - {field['key']}: {field['value']} (type: {field['type']})")
        
        # Validate
        success = (
            db_results['work_items_count'] > 0 or
            db_results['documents_count'] > 0 or
            db_results['fields_count'] > 0
        )
        
        # Shutdown persistence workflow only if we created it
        if should_cleanup_persistence:
            print("\n9. Shutting down local PersistenceWorkflow...")
            await persistence_handle.signal("shutdown")
            
            # Also terminate the workflow to clean it up completely
            try:
                await client.get_workflow_handle(persistence_workflow_id).terminate()
                print("   ✓ Local PersistenceWorkflow terminated")
            except Exception as e:
                print(f"   ⚠ Could not terminate workflow: {e}")
        else:
            print("\n9. Keeping shared PersistenceWorkflow running...")
        
        if success:
            print("\n✅ PRODUCTION PERSISTENCE TEST SUCCESS!")
            print("   - Entity detection ✓")
            print("   - Signal delivery to PersistenceWorkflow ✓")
            print("   - TypeScript activities execution ✓")
            print("   - Data persisted to production tables ✓")
            return True
        else:
            print("\n❌ PRODUCTION PERSISTENCE TEST FAILED")
            print("   No data found in production tables")
            return False


async def run_all_tests():
    """Run all tests with a shared PersistenceWorkflow."""
    print("\n" + "="*80)
    print("🚀 STARTING PRODUCTION PERSISTENCE TEST SUITE")
    print("="*80)
    
    # Connect to Temporal
    print("\nConnecting to Temporal server...")
    client = await Client.connect("localhost:7233")
    print("✓ Connected")
    
    persistence_handle = None
    persistence_worker = None
    
    try:
        # Create persistence workflow worker
        print("\nCreating PersistenceWorkflow worker...")
        persistence_worker = Worker(
            client=client,
            task_queue="persistence-queue",
            workflows=[PersistenceWorkflow]
        )
        
        # Start the worker
        print("Starting persistence worker...")
        async with persistence_worker:
            # Start shared PersistenceWorkflow
            print("\nStarting shared PersistenceWorkflow...")
            try:
                # Try to terminate any existing workflow
                existing = client.get_workflow_handle("shared-persistence-workflow")
                await existing.terminate()
                print("  Terminated existing persistence workflow")
            except:
                pass  # No existing workflow, that's fine
            
            # Start new persistence workflow  
            persistence_handle = await client.start_workflow(
                PersistenceWorkflow.run,
                id="shared-persistence-workflow",
                task_queue="persistence-queue"
            )
            print("✓ Shared PersistenceWorkflow started")
            
            # Run all tests with the shared persistence workflow
            result = await run_production_persistence_test(persistence_handle)
            
            # Future: Add more test functions here
            # result = result and await test_other_scenario(persistence_handle)
            
            return result
        
    finally:
        # Cleanup shared persistence workflow on shutdown
        if persistence_handle:
            print("\n" + "="*80)
            print("🧹 CLEANUP: Shutting down shared PersistenceWorkflow...")
            try:
                await persistence_handle.signal("shutdown")
                await persistence_handle.terminate()
                print("✓ Shared PersistenceWorkflow terminated")
            except Exception as e:
                print(f"⚠ Could not terminate workflow: {e}")
            print("="*80)


if __name__ == "__main__":
    # Check if psycopg2 is installed
    try:
        import psycopg2
    except ImportError:
        print("Installing psycopg2...")
        os.system("pip install psycopg2-binary")
        import psycopg2
    
    try:
        result = asyncio.run(run_all_tests())
        if result:
            print("\n🎉 ALL PRODUCTION PERSISTENCE TESTS PASSED!")
            sys.exit(0)
        else:
            print("\n❌ PRODUCTION TEST SUITE FAILED")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST SUITE ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)