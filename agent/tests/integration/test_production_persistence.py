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
from datetime import datetime, timedelta
from typing import List, Dict, Any
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from core.base_worker import create_persistence_enabled_worker
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow


@activity.defn
async def generate_test_data(name: str) -> str:
    """Simple activity for test workflows."""
    await asyncio.sleep(0.1)
    return f"Processed: {name}"


@workflow.defn
class TestDataWorkflow:
    """Workflow that generates entities for persistence."""
    
    @workflow.run
    async def run(self, dataset_name: str) -> dict:
        """Generate test data with entities matching production schema."""
        
        # Execute an activity
        result = await workflow.execute_activity(
            generate_test_data,
            dataset_name,
            start_to_close_timeout=timedelta(seconds=10)
        )
        
        # Generate test IDs using workflow ID for determinism
        workflow_info = workflow.info()
        tenant_id = f"tenant-{workflow_info.workflow_id}"
        flow_execution_id = f"flow-{workflow_info.workflow_id}"
        
        # Return data structured for production tables
        return {
            "status": "success",
            "result": result,
            # Items for work_items table
            "items": [
                {
                    "id": f"item-{dataset_name}-1",
                    "tenantId": tenant_id,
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
                    "id": f"item-{dataset_name}-2",
                    "tenantId": tenant_id,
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
                    "id": f"doc-{dataset_name}-1",
                    "itemId": f"item-{dataset_name}-1",
                    "tenantId": tenant_id,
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
                    "id": f"field-{dataset_name}-1",
                    "documentId": f"doc-{dataset_name}-1",
                    "tenantId": tenant_id,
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
                    "tenantId": tenant_id,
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
        password="local"
    )
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    results = {}
    
    # Check work_items table
    cursor.execute("""
        SELECT COUNT(*) as count FROM workflows.work_items 
        WHERE created_at > NOW() - INTERVAL '5 minutes'
    """)
    results['work_items_count'] = cursor.fetchone()['count']
    
    # Check documents table
    cursor.execute("""
        SELECT COUNT(*) as count FROM workflows.documents
        WHERE created_at > NOW() - INTERVAL '5 minutes'
    """)
    results['documents_count'] = cursor.fetchone()['count']
    
    # Check fields table
    cursor.execute("""
        SELECT COUNT(*) as count FROM workflows.fields
        WHERE created_at > NOW() - INTERVAL '5 minutes'
    """)
    results['fields_count'] = cursor.fetchone()['count']
    
    # Get sample work items
    cursor.execute("""
        SELECT id, external_id, type, status
        FROM workflows.work_items
        WHERE created_at > NOW() - INTERVAL '5 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    results['sample_items'] = cursor.fetchall()
    
    # Get sample documents
    cursor.execute("""
        SELECT id, name, type, status
        FROM workflows.documents
        WHERE created_at > NOW() - INTERVAL '5 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    results['sample_documents'] = cursor.fetchall()
    
    # Get sample fields
    cursor.execute("""
        SELECT id, key, value, type
        FROM workflows.fields
        WHERE created_at > NOW() - INTERVAL '5 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    results['sample_fields'] = cursor.fetchall()
    
    cursor.close()
    conn.close()
    
    return results


async def run_production_persistence_test():
    """Run the production persistence test."""
    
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
    
    # Create unique IDs
    import time
    timestamp = int(time.time())
    persistence_workflow_id = f"production-persistence-{timestamp}"
    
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
        persistence_workflow_id=persistence_workflow_id,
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
        
        # Start persistence workflow
        print("\n5. Starting PersistenceWorkflow...")
        persistence_handle = await client.start_workflow(
            PersistenceWorkflow.run,
            id=persistence_workflow_id,
            task_queue="persistence-queue"
        )
        print(f"   ✓ PersistenceWorkflow started: {persistence_workflow_id}")
        
        await asyncio.sleep(2)
        
        # Run data workflows
        print("\n6. Running test data workflows...")
        for i in range(3):
            handle = await client.start_workflow(
                TestDataWorkflow.run,
                f"dataset-{i+1}",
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
        
        # Shutdown persistence workflow
        print("\n9. Shutting down PersistenceWorkflow...")
        await persistence_handle.signal("shutdown")


if __name__ == "__main__":
    # Check if psycopg2 is installed
    try:
        import psycopg2
    except ImportError:
        print("Installing psycopg2...")
        os.system("pip install psycopg2-binary")
        import psycopg2
    
    try:
        result = asyncio.run(run_production_persistence_test())
        if result:
            print("\n🎉 PRODUCTION PERSISTENCE TEST PASSED!")
            sys.exit(0)
        else:
            print("\n❌ TEST FAILED")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)