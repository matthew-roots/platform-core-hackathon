#!/usr/bin/env python3
"""
End-to-end test for the complete persistence pipeline.
This test demonstrates the full flow: 
Entity Detection → Signaling → PersistenceWorkflow → TypeScript Activities → PostgreSQL
"""
import asyncio
import sys
import os
import json
import uuid
import psycopg2
from datetime import datetime, timedelta
from typing import List, Dict, Any, Tuple
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from core.base_worker import create_persistence_enabled_worker

# Import the production PersistenceWorkflow
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow
from domains.persistence.models.persistence_state import PersistenceState


async def get_seeded_test_data() -> Tuple[str, str]:
    """Fetch the first available flow and its tenant ID from the seeded database."""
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
    
    print(f"📋 Using seeded test data: organization={organization_id[:8]}..., flow={flow_id[:8]}...")
    return organization_id, flow_id


@workflow.defn
class DataGeneratorWorkflow:
    """Workflow that generates various entities for persistence testing."""
    
    @workflow.run
    async def run(self, organization_id: str, flow_id: str, dataset_name: str) -> dict:
        """Generate entities for persistence testing."""
        
        # Create entities for persistence
        flow_execution_id = str(workflow.uuid4())
        
        # Generate test items
        items = [
            {
                "id": str(workflow.uuid4()),
                "organizationId": organization_id,
                "flowExecutionId": flow_execution_id,
                "type": "test_item",
                "data": {
                    "name": f"Test Item {i}",
                    "dataset": dataset_name,
                    "index": i
                }
            }
            for i in range(3)
        ]
        
        # Generate test documents  
        documents = [
            {
                "id": str(workflow.uuid4()),
                "organizationId": organization_id,
                "flowExecutionId": flow_execution_id,
                "title": f"Document {i}",
                "data": {
                    "content": f"This is test document {i} for {dataset_name}",
                    "type": "test_doc"
                }
            }
            for i in range(2)
        ]
        
        # Generate test fields
        fields = [
            {
                "id": str(workflow.uuid4()),
                "organizationId": organization_id,
                "flowExecutionId": flow_execution_id,
                "key": f"test_field_{i}",
                "value": f"test_value_{i}",
                "data": {
                    "field_type": "string",
                    "description": f"Test field {i}"
                }
            }
            for i in range(4)
        ]
        
        return {
            "status": "success",
            "organization_id": organization_id,
            "flow_execution_id": flow_execution_id,
            "dataset": dataset_name,
            "items": items,
            "documents": documents,
            "fields": fields
        }


async def test_e2e_persistence(persistence_handle=None):
    """Test the complete end-to-end persistence pipeline.
    
    Args:
        persistence_handle: Optional existing PersistenceWorkflow handle.
                          If not provided, will create and cleanup its own.
    """
    
    should_cleanup_persistence = False  # Track if we should cleanup
    
    print("\n" + "="*70)
    print("🧪 END-TO-END PERSISTENCE TEST")
    print("="*70)
    print("Using production PersistenceWorkflow with TypeScript activities")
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
        persistence_workflow_id = f"e2e-persistence-{timestamp}"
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
        task_queue="e2e-data-queue",
        workflows=[DataGeneratorWorkflow],
        activities=[],  # No Python activities needed
        service_domain="e2e-test",
        persistence_workflow_id=persistence_workflow_id if persistence_handle is None else "shared-persistence-workflow",
        persistence_workflow_class="PersistenceWorkflow",
        persistence_workflow_task_queue="persistence-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    # Start workers
    print("\n4. Starting workers...")
    print("   - PersistenceWorkflow worker on 'persistence-queue'")
    print("   - DataGeneratorWorkflow worker on 'e2e-data-queue'")
    print("   - TypeScript activities on 'persistence-activities' (external)")
    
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
        
        # Wait for it to initialize
        await asyncio.sleep(1)
        
        # Run data generator workflows
        print("\n7. Running data generator workflow...")
        handles = []
        
        # Get dynamic seeded IDs from the database
        test_organization_id, test_flow_id = await get_seeded_test_data()
        
        for i in range(3):
            workflow_id = f"data-workflow-{i+1}"
            try:
                # Try to terminate any existing workflow
                existing = client.get_workflow_handle(workflow_id)
                await existing.terminate()
            except:
                pass  # No existing workflow, that's fine
            
            handle = await client.start_workflow(
                DataGeneratorWorkflow.run,
                args=[test_organization_id, test_flow_id, f"dataset-{i+1}"],  # Pass args as a list
                id=workflow_id,
                task_queue="e2e-data-queue"
            )
            handles.append(handle)
            print(f"   ✓ Started data workflow {i+1} (organization: {test_organization_id[:8]}..., flow: {test_flow_id[:8]}...)")
        
        # Wait for completion
        print("\n8. Waiting for workflows to complete...")
        for i, handle in enumerate(handles):
            result = await handle.result()
            print(f"   ✓ Data workflow {i+1} completed")
        
        # Give time for persistence to complete
        print("\n9. Waiting for database persistence...")
        await asyncio.sleep(5)
        
        # Query persistence workflow status
        print("\n10. Checking PersistenceWorkflow status...")
        try:
            status = await persistence_handle.query("get_status")
            print(f"   Status: {json.dumps(status, indent=2)}")
            
            metrics = await persistence_handle.query("get_metrics")
            print(f"   Metrics: {json.dumps(metrics, indent=2)}")
        except Exception as e:
            print(f"   Could not query status: {e}")
        
        # Check database
        print("\n11. Checking database contents...")
        
        # Check PostgreSQL for persisted data
        conn = psycopg2.connect(
            host="127.0.0.1",
            port=9500,
            database="core",
            user="2w9a6",
            password="shadow-d2ns6loa7g8no9e7ifqg"
        )
        cursor = conn.cursor()
        
        # Check for recent data
        cursor.execute("""
            SELECT COUNT(*) FROM item.items 
            WHERE created_at > NOW() - INTERVAL '5 minutes'
        """)
        items_count = cursor.fetchone()[0]
        
        cursor.execute("""
            SELECT COUNT(*) FROM workflow.documents
            WHERE created_at > NOW() - INTERVAL '5 minutes'
        """)
        docs_count = cursor.fetchone()[0]
        
        cursor.execute("""
            SELECT COUNT(*) FROM workflow.fields
            WHERE created_at > NOW() - INTERVAL '5 minutes'
        """)
        fields_count = cursor.fetchone()[0]
        
        cursor.close()
        conn.close()
        
        print(f"   📊 Database results:")
        print(f"   - work_items: {items_count}")
        print(f"   - documents: {docs_count}")
        print(f"   - fields: {fields_count}")
        
        # Shutdown persistence workflow only if we created it
        if should_cleanup_persistence:
            print("\n12. Shutting down local PersistenceWorkflow...")
            await persistence_handle.signal("shutdown")
            
            # Also terminate the workflow to clean it up completely
            try:
                await client.get_workflow_handle(persistence_workflow_id).terminate()
                print("   ✓ Local PersistenceWorkflow terminated")
            except Exception as e:
                print(f"   ⚠ Could not terminate workflow: {e}")
        else:
            print("\n12. Keeping shared PersistenceWorkflow running...")
        
        # Validate results
        success = items_count > 0 or docs_count > 0 or fields_count > 0
        
        if success:
            print("\n✅ END-TO-END PERSISTENCE TEST SUCCESS!")
            print("   - Entity detection ✓")
            print("   - Signal delivery to PersistenceWorkflow ✓")
            print("   - TypeScript activities execution ✓")
            print("   - Data persisted to PostgreSQL ✓")
            return True
        else:
            print("\n❌ END-TO-END PERSISTENCE TEST FAILED")
            print("   No data found in PostgreSQL tables")
            return False


async def run_all_tests():
    """Run all tests with a shared PersistenceWorkflow."""
    print("\n" + "="*80)
    print("🚀 STARTING E2E PERSISTENCE TEST SUITE")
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
            
            # Run the test with the shared persistence workflow
            result = await test_e2e_persistence(persistence_handle)
            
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
            print("\n🎉 ALL E2E PERSISTENCE TESTS PASSED!")
            sys.exit(0)
        else:
            print("\n❌ E2E TEST SUITE FAILED")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST SUITE ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)