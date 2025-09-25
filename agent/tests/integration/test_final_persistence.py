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
from temporalio import workflow, activity
from temporalio.exceptions import WorkflowAlreadyStartedError
from datetime import timedelta
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow
from domains.persistence.activities import persistStepLifecycle, persistWorkflowLifecycle, persistItems
from core.base_worker import create_persistence_enabled_worker


@activity.defn
async def process_document(doc_name: str, organization_id: str) -> dict:
    """Activity that simulates document processing."""
    await asyncio.sleep(0.1)  # Simulate processing
    return {
        "processed": True,
        "doc_name": doc_name,
        "page_count": 5,
        "organization_id": organization_id
    }


@activity.defn  
async def extract_fields(doc_id: str, organization_id: str) -> dict:
    """Activity that simulates field extraction."""
    await asyncio.sleep(0.1)  # Simulate extraction
    return {
        "extracted": True,
        "field_count": 3,
        "doc_id": doc_id,
        "organization_id": organization_id
    }


@activity.defn
async def validate_item(item_id: str, organization_id: str) -> dict:
    """Activity that simulates item validation."""
    await asyncio.sleep(0.1)  # Simulate validation
    return {
        "validated": True,
        "item_id": item_id,
        "organization_id": organization_id,
        "validation_score": 0.95
    }


@workflow.defn
class SimpleTestWorkflow:
    """Simple workflow that executes activities to generate step executions."""
    
    @workflow.run
    async def run(self, organization_id: str, flow_id: str) -> dict:
        """Run workflow with activities that will create step executions."""
        workflow_info = workflow.info()
        
        # Generate deterministic UUIDs for all IDs using workflow utilities
        item_id = workflow.uuid4()
        doc_id = workflow.uuid4()
        field_id = workflow.uuid4()
        flow_execution_id = workflow.uuid4()
        
        # Execute activities to generate step executions
        doc_result = await workflow.execute_activity(
            process_document,
            args=[f"document-{workflow_info.workflow_id}.pdf", organization_id],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id="process_document_step"
        )
        
        field_result = await workflow.execute_activity(
            extract_fields,
            args=[str(doc_id), organization_id],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id="extract_fields_step"
        )
        
        validation_result = await workflow.execute_activity(
            validate_item,
            args=[str(item_id), organization_id],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id="validate_item_step"
        )
        
        return {
            "status": "success",
            "processing_results": {
                "document": doc_result,
                "fields": field_result,
                "validation": validation_result
            },
            "items": [
                {
                    "id": item_id,
                    "organizationId": organization_id,
                    "flowExecutionId": flow_execution_id,
                    "externalId": f"ext-{workflow_info.workflow_id}",
                    "type": "test-item",
                    "status": "validated",
                    "data": {"test": "data", "score": validation_result["validation_score"]}
                }
            ],
            "documents": [
                {
                    "id": doc_id,
                    "itemId": item_id,
                    "organizationId": organization_id,
                    "flowExecutionId": flow_execution_id,
                    "type": "pdf",
                    "name": f"document-{workflow_info.workflow_id}.pdf",
                    "status": "processed",
                    "pageCount": doc_result["page_count"]
                }
            ],
            "fields": [
                {
                    "id": field_id,
                    "documentId": doc_id,
                    "organizationId": organization_id,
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
    
    # Use consistent persistence workflow ID for all tests
    persistence_id = "persistence-workflow-test"  # Single shared persistence workflow
    test_id = str(uuid.uuid4())  # Unique ID for each test workflow
    
    # Get seeded tenant and flow data from database
    import psycopg2
    conn = psycopg2.connect(
        host="127.0.0.1",
        port=9500,
        database="core",
        user="2w9a6",
        password="shadow-d2ns6loa7g8no9e7ifqg"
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
    
    print(f"📋 Using seeded test data: organization={organization_id}, flow={flow_id}")
    
    print(f"\n1. Starting PersistenceWorkflow: {persistence_id}")
    
    # Start persistence workflow with persistence activities
    persistence_worker = Worker(
        client=client,
        task_queue="persistence-queue",
        workflows=[PersistenceWorkflow],
        activities=[persistStepLifecycle, persistWorkflowLifecycle, persistItems]
    )
    
    # Also create worker for persistence-activities task queue (where workflow expects activities)
    persistence_activities_worker = Worker(
        client=client,
        task_queue="persistence-activities",
        activities=[persistStepLifecycle, persistWorkflowLifecycle, persistItems]
    )
    
    # Create test worker with interceptors
    print("\n2. Creating test worker with persistence interceptors...")
    test_worker = create_persistence_enabled_worker(
        client=client,
        task_queue="final-test-queue",
        workflows=[SimpleTestWorkflow],
        activities=[process_document, extract_fields, validate_item],
        service_domain="final-test",
        persistence_workflow_id=persistence_id,
        persistence_workflow_class="PersistenceWorkflow",
        persistence_workflow_task_queue="persistence-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    async with persistence_worker, persistence_activities_worker, test_worker:
        print("   ✓ Workers started")
        
        # Start persistence workflow (or get existing handle if already running)
        try:
            persistence_handle = await client.start_workflow(
                PersistenceWorkflow.run,
                id=persistence_id,
                task_queue="persistence-queue"
            )
            print(f"   ✓ PersistenceWorkflow started: {persistence_id}")
        except WorkflowAlreadyStartedError:
            persistence_handle = client.get_workflow_handle(persistence_id)
            print(f"   ✓ PersistenceWorkflow already running: {persistence_id}")
        
        await asyncio.sleep(2)
        
        # Run test workflow  
        print(f"\n3. Running test workflow: {test_id}")
        test_handle = await client.start_workflow(
            SimpleTestWorkflow.run,
            args=[organization_id, flow_id],
            id=test_id,
            task_queue="final-test-queue"
        )
        
        result = await test_handle.result()
        print(f"   ✓ Test workflow completed")
        print(f"   - Entities detected: {len(result.get('items', [])) + len(result.get('documents', [])) + len(result.get('fields', []))}")
        
        # Wait for persistence  
        print("\n4. Waiting for persistence activities...")
        await asyncio.sleep(5)
        
        # First check if persistence workflow is still running
        print("\n5. Checking persistence workflow status...")
        try:
            description = await persistence_handle.describe()
            print(f"   Status: {description.status}")
            
            if description.status.name == "RUNNING":
                # Send shutdown signal to trigger final flush
                print("   Triggering final flush in PersistenceWorkflow...")
                await persistence_handle.signal("shutdown")
                print("   ✓ Sent shutdown signal")
                await asyncio.sleep(5)  # Wait for final flush to complete
            else:
                print(f"   ⚠ Persistence workflow already {description.status.name}, cannot send shutdown signal")
        except Exception as e:
            print(f"   ⚠ Could not check/signal persistence workflow: {e}")
        
        # Check database
        print("\n6. Checking production tables...")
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
        
        # Check tables
        cursor.execute("SELECT COUNT(*) as count FROM item.items WHERE created_at > NOW() - INTERVAL '1 minute'")
        work_items = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM workflow.documents WHERE created_at > NOW() - INTERVAL '1 minute'")
        documents = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM workflow.fields WHERE created_at > NOW() - INTERVAL '1 minute'")
        fields = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM workflow.flow_executions WHERE started_at > NOW() - INTERVAL '1 minute'")
        flow_execs = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM workflow.step_executions WHERE started_at > NOW() - INTERVAL '1 minute'")
        step_execs = cursor.fetchone()['count']
        
        cursor.close()
        conn.close()
        
        print("\n" + "="*70)
        print("📊 RESULTS:")
        print("="*70)
        print(f"flow_executions table: {flow_execs} records")
        print(f"step_executions table: {step_execs} records")
        print(f"work_items table: {work_items} records")
        print(f"documents table: {documents} records")
        print(f"fields table: {fields} records")
        
        # Clean up the persistence workflow
        print("\n7. Cleaning up PersistenceWorkflow...")
        try:
            await persistence_handle.signal("shutdown")
            print("   ✓ Sent shutdown signal, waiting for final flush...")
            await asyncio.sleep(3)  # Give time for final flush
            await persistence_handle.terminate()
            print("   ✓ PersistenceWorkflow terminated")
        except Exception as e:
            print(f"   ⚠ Could not terminate workflow: {e}")
        
        if flow_execs > 0 and step_execs > 0:
            print("\n✅ SUCCESS - Both flow and step executions persisted!")
            if work_items > 0 or documents > 0 or fields > 0:
                print("✅ Entity data also persisted successfully!")
            return True
        else:
            print("\n❌ FAILED - Missing persistence data:")
            if flow_execs == 0:
                print("  - No flow_executions")
            if step_execs == 0:
                print("  - No step_executions")
            if work_items == 0 and documents == 0 and fields == 0:
                print("  - No entity data")
            return False


if __name__ == "__main__":
    result = asyncio.run(run_test())
    sys.exit(0 if result else 1)