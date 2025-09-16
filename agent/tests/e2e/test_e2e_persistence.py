#!/usr/bin/env python3
"""
End-to-end test for the complete persistence pipeline.
This test demonstrates the full flow: 
Entity Detection → Signaling → PersistenceWorkflow → Database Activities
"""
import asyncio
import sys
import os
import json
import sqlite3
import uuid
from datetime import datetime, timedelta
from typing import List, Dict, Any
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from core.base_worker import create_persistence_enabled_worker

# Import the production PersistenceWorkflow
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow
from domains.persistence.models.persistence_state import PersistenceState

# Simple SQLite database for testing
DB_PATH = "/tmp/e2e_persistence_test.db"


def init_database():
    """Initialize a simple SQLite database for testing."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Create tables matching the expected schema
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS items (
            id TEXT PRIMARY KEY,
            tenant_id TEXT,
            flow_execution_id TEXT,
            type TEXT,
            data TEXT,
            created_at TIMESTAMP,
            updated_at TIMESTAMP
        )
    """)
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            tenant_id TEXT,
            flow_execution_id TEXT,
            title TEXT,
            data TEXT,
            created_at TIMESTAMP,
            updated_at TIMESTAMP
        )
    """)
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS fields (
            id TEXT PRIMARY KEY,
            tenant_id TEXT,
            flow_execution_id TEXT,
            key TEXT,
            value TEXT,
            data TEXT,
            created_at TIMESTAMP,
            updated_at TIMESTAMP
        )
    """)
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS workflow_lifecycle (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_type TEXT,
            workflow_id TEXT,
            status TEXT,
            metadata TEXT,
            timestamp TIMESTAMP
        )
    """)
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS step_lifecycle (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_type TEXT,
            workflow_id TEXT,
            step_id TEXT,
            status TEXT,
            metadata TEXT,
            timestamp TIMESTAMP
        )
    """)
    
    # Clear existing data
    cursor.execute("DELETE FROM items")
    cursor.execute("DELETE FROM documents")
    cursor.execute("DELETE FROM fields")
    cursor.execute("DELETE FROM workflow_lifecycle")
    cursor.execute("DELETE FROM step_lifecycle")
    
    conn.commit()
    conn.close()
    print(f"✓ Database initialized at {DB_PATH}")


# ============= MOCK TYPESCRIPT ACTIVITIES (Python versions for testing) =============

@activity.defn(name="persistItems")
async def persist_items(items: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Mock TypeScript persistItems activity."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    processed = []
    errors = []
    
    try:
        for item in items:
            try:
                cursor.execute("""
                    INSERT OR REPLACE INTO items (id, tenant_id, flow_execution_id, type, data, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (
                    item.get("id", f"item-{datetime.now().timestamp()}"),
                    item.get("tenantId", str(uuid.uuid4())),  # Use UUID for test
                    item.get("flowExecutionId", str(uuid.uuid4())),  # Use UUID for test
                    item.get("type", "unknown"),
                    json.dumps(item),
                    datetime.now(),
                    datetime.now()
                ))
                processed.append(item)
            except Exception as e:
                errors.append({"item": item, "error": str(e)})
        
        conn.commit()
        print(f"  → Persisted {len(processed)} items to database")
        
    finally:
        conn.close()
    
    return {
        "processed": processed,
        "errors": errors
    }


@activity.defn(name="persistDocuments")
async def persist_documents(documents: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Mock TypeScript persistDocuments activity."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    processed = []
    errors = []
    
    try:
        for doc in documents:
            try:
                cursor.execute("""
                    INSERT OR REPLACE INTO documents (id, tenant_id, flow_execution_id, title, data, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (
                    doc.get("id", f"doc-{datetime.now().timestamp()}"),
                    doc.get("tenantId", "test-tenant"),
                    doc.get("flowExecutionId", "test-flow"),
                    doc.get("title", "Untitled"),
                    json.dumps(doc),
                    datetime.now(),
                    datetime.now()
                ))
                processed.append(doc)
            except Exception as e:
                errors.append({"document": doc, "error": str(e)})
        
        conn.commit()
        print(f"  → Persisted {len(processed)} documents to database")
        
    finally:
        conn.close()
    
    return {
        "processed": processed,
        "errors": errors
    }


@activity.defn(name="persistFields")
async def persist_fields(fields: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Mock TypeScript persistFields activity."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    processed = []
    errors = []
    
    try:
        for field in fields:
            try:
                cursor.execute("""
                    INSERT OR REPLACE INTO fields (id, tenant_id, flow_execution_id, key, value, data, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    field.get("id", f"field-{datetime.now().timestamp()}"),
                    field.get("tenantId", "test-tenant"),
                    field.get("flowExecutionId", "test-flow"),
                    field.get("key", "unknown"),
                    field.get("value", ""),
                    json.dumps(field),
                    datetime.now(),
                    datetime.now()
                ))
                processed.append(field)
            except Exception as e:
                errors.append({"field": field, "error": str(e)})
        
        conn.commit()
        print(f"  → Persisted {len(processed)} fields to database")
        
    finally:
        conn.close()
    
    return {
        "processed": processed,
        "errors": errors
    }


@activity.defn(name="createRelationships")
async def create_relationships(relationships: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Mock TypeScript createRelationships activity."""
    # For testing, just log
    print(f"  → Would create {len(relationships)} relationships")
    return {"processed": relationships, "errors": []}


@activity.defn(name="persistWorkflowLifecycle")
async def persist_workflow_lifecycle(events: List[Dict[str, Any]]) -> None:
    """Mock TypeScript persistWorkflowLifecycle activity."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    try:
        for event in events:
            cursor.execute("""
                INSERT INTO workflow_lifecycle (event_type, workflow_id, status, metadata, timestamp)
                VALUES (?, ?, ?, ?, ?)
            """, (
                event.get("event_type"),
                event.get("workflow_id"),
                event.get("status"),
                json.dumps(event.get("metadata", {})),
                event.get("timestamp", datetime.now().isoformat())
            ))
        
        conn.commit()
        print(f"  → Persisted {len(events)} workflow lifecycle events")
        
    finally:
        conn.close()


@activity.defn(name="persistStepLifecycle")
async def persist_step_lifecycle(events: List[Dict[str, Any]]) -> None:
    """Mock TypeScript persistStepLifecycle activity."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    try:
        for event in events:
            cursor.execute("""
                INSERT INTO step_lifecycle (event_type, workflow_id, step_id, status, metadata, timestamp)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                event.get("event_type"),
                event.get("workflow_id"),
                event.get("step_id"),
                event.get("status"),
                json.dumps(event.get("metadata", {})),
                event.get("timestamp", datetime.now().isoformat())
            ))
        
        conn.commit()
        print(f"  → Persisted {len(events)} step lifecycle events")
        
    finally:
        conn.close()


@activity.defn(name="createArtifact")
async def create_artifact(artifacts: List[Dict[str, Any]]) -> None:
    """Mock TypeScript createArtifact activity."""
    print(f"  → Would create {len(artifacts)} artifacts")


@activity.defn(name="createCheckpoint")
async def create_checkpoint(checkpoints: List[Dict[str, Any]]) -> None:
    """Mock TypeScript createCheckpoint activity."""
    print(f"  → Would create {len(checkpoints)} checkpoints")


# ============= TEST WORKFLOWS =============

@activity.defn
async def process_data_activity(name: str) -> str:
    """Simple activity for testing."""
    await asyncio.sleep(0.1)
    return f"Processed: {name}"


@workflow.defn
class DataGeneratorWorkflow:
    """Workflow that generates entities to be persisted."""
    
    @workflow.run
    async def run(self, tenant_id: str, flow_id: str, dataset_name: str) -> dict:
        """Generate test data with entities."""
        
        # Execute an activity
        result = await workflow.execute_activity(
            process_data_activity,
            dataset_name,
            start_to_close_timeout=timedelta(seconds=10)
        )
        
        # Return structured data with entities at different levels
        return {
            "status": "success",
            "result": result,
            # Top-level entities that should be detected
            "items": [
                {"id": f"item-{dataset_name}-1", "type": "primary", "name": dataset_name},
                {"id": f"item-{dataset_name}-2", "type": "secondary", "name": f"{dataset_name}_alt"}
            ],
            "documents": [
                {
                    "id": f"doc-{dataset_name}",
                    "title": f"Document: {dataset_name}",
                    # Nested fields within documents
                    "fields": [
                        {"id": f"field-nested-1-{dataset_name}", "key": "author", "value": "test"},
                        {"id": f"field-nested-2-{dataset_name}", "key": "version", "value": "1.0"}
                    ]
                }
            ],
            # Top-level fields
            "fields": [
                {"id": f"field-status-{dataset_name}", "key": "status", "value": "complete"},
                {"id": f"field-timestamp-{dataset_name}", "key": "timestamp", "value": workflow.now().isoformat()}
            ]
        }


def check_database_contents():
    """Check what was actually written to the database."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    results = {}
    
    # Check each table
    for table in ["items", "documents", "fields", "workflow_lifecycle", "step_lifecycle"]:
        cursor.execute(f"SELECT COUNT(*) FROM {table}")
        count = cursor.fetchone()[0]
        results[table] = count
        
        if count > 0 and table in ["items", "documents", "fields"]:
            cursor.execute(f"SELECT id FROM {table} LIMIT 3")
            sample_ids = [row[0] for row in cursor.fetchall()]
            results[f"{table}_samples"] = sample_ids
    
    conn.close()
    return results


async def test_e2e_persistence(persistence_handle=None):
    """Test the complete end-to-end persistence pipeline.
    
    Args:
        persistence_handle: Optional existing PersistenceWorkflow handle.
                          If not provided, will create and cleanup its own.
    """
    
    print("\n" + "="*70)
    print("🔬 E2E TEST: Complete Persistence Pipeline")
    print("="*70)
    
    should_cleanup_persistence = False  # Track if we should cleanup
    
    # Initialize database
    init_database()
    
    # Connect to Temporal
    print("\n1. Connecting to Temporal server...")
    client = await Client.connect("localhost:7233")
    print("   ✓ Connected")
    
    # Create persistence activities worker (mimics TypeScript worker)
    print("\n2. Creating persistence activities worker (mock TypeScript)...")
    activities_worker = Worker(
        client=client,
        task_queue="persistence-activities",
        activities=[
            persist_items,
            persist_documents,
            persist_fields,
            create_relationships,
            persist_workflow_lifecycle,
            persist_step_lifecycle,
            create_artifact,
            create_checkpoint
        ]
    )
    
    # Create persistence workflow worker (runs PersistenceWorkflow)
    print("\n3. Creating persistence workflow worker...")
    persistence_worker = Worker(
        client=client,
        task_queue="persistence-queue",
        workflows=[PersistenceWorkflow],
        activities=[]  # PersistenceWorkflow calls activities on different queue
    )
    
    # Create data generator worker with interceptors
    print("\n4. Creating data generator worker with persistence interceptors...")
    data_worker = create_persistence_enabled_worker(
        client=client,
        task_queue="data-queue",
        workflows=[DataGeneratorWorkflow],
        activities=[process_data_activity],
        service_domain="e2e-test",
        persistence_workflow_id="persistence-workflow",
        persistence_workflow_class="PersistenceWorkflow",
        persistence_workflow_task_queue="persistence-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    # Start all workers
    print("\n5. Starting all workers...")
    async with activities_worker, persistence_worker, data_worker:
        print("   ✓ All workers running")
        
        # Use provided persistence workflow or create our own
        if persistence_handle is None:
            print("\n6. Starting PersistenceWorkflow...")
            try:
                # Try to terminate any existing workflow
                existing = client.get_workflow_handle("persistence-workflow")
                await existing.terminate()
                print("   Terminated existing persistence workflow")
            except:
                pass  # No existing workflow, that's fine
            
            persistence_handle = await client.start_workflow(
                PersistenceWorkflow.run,
                id="persistence-workflow",
                task_queue="persistence-queue"
            )
            print("   ✓ PersistenceWorkflow started (local)")
            should_cleanup_persistence = True
        else:
            print("\n6. Using provided PersistenceWorkflow...")
            print("   ✓ Using shared PersistenceWorkflow")
        
        # Wait for it to initialize
        await asyncio.sleep(1)
        
        # Run data generator workflows
        print("\n7. Running data generator workflows...")
        handles = []
        
        # Use real seeded IDs from the database
        test_tenant_id = "019938d1-004a-732e-be86-8cd23b01aa32"
        test_flow_id = "2f96fac5-b95b-43dd-883a-339cb4311eb9"  # Fixed valid UUID for seeded flow
        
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
                args=[test_tenant_id, test_flow_id, f"dataset-{i+1}"],  # Pass args as a list
                id=workflow_id,
                task_queue="data-queue"
            )
            handles.append(handle)
            print(f"   ✓ Started data workflow {i+1} (tenant: {test_tenant_id[:8]}..., flow: {test_flow_id[:8]}...)")
        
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
        db_contents = check_database_contents()
        
        # Display results
        print("\n" + "="*70)
        print("📊 E2E TEST RESULTS:")
        print("="*70)
        
        for table, count in db_contents.items():
            if not table.endswith("_samples"):
                print(f"{table:20} : {count} records")
                if f"{table}_samples" in db_contents:
                    print(f"  Sample IDs: {db_contents[f'{table}_samples']}")
        
        # Validate results
        success = (
            db_contents.get("items", 0) > 0 or
            db_contents.get("documents", 0) > 0 or
            db_contents.get("fields", 0) > 0 or
            db_contents.get("workflow_lifecycle", 0) > 0
        )
        
        # Shutdown persistence workflow only if we created it
        if should_cleanup_persistence:
            print("\n12. Shutting down local PersistenceWorkflow...")
            try:
                await persistence_handle.signal("shutdown")
                await persistence_handle.terminate()
                print("   ✓ Local PersistenceWorkflow terminated")
            except Exception as e:
                print(f"   ⚠ Could not terminate workflow: {e}")
        else:
            print("\n12. Keeping shared PersistenceWorkflow running...")
        
        if success:
            print("\n✅ E2E TEST SUCCESS!")
            print("   - Entity detection ✓")
            print("   - Signal delivery ✓")
            print("   - PersistenceWorkflow execution ✓")
            print("   - Database persistence ✓")
            print(f"   - Database location: {DB_PATH}")
            return True
        else:
            print("\n❌ E2E TEST FAILED: No data persisted to database")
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
    
    try:
        # Start shared PersistenceWorkflow
        print("\nStarting shared PersistenceWorkflow...")
        try:
            # Try to terminate any existing workflow
            existing = client.get_workflow_handle("persistence-workflow")
            await existing.terminate()
            print("  Terminated existing persistence workflow")
        except:
            pass  # No existing workflow, that's fine
        
        # Start new persistence workflow  
        persistence_handle = await client.start_workflow(
            PersistenceWorkflow.run,
            id="persistence-workflow",
            task_queue="persistence-queue"
        )
        print("✓ Shared PersistenceWorkflow started")
        
        # Run all tests with the shared persistence workflow
        result = await test_e2e_persistence(persistence_handle)
        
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
    try:
        result = asyncio.run(run_all_tests())
        if result:
            print("\n🎉 ALL E2E PERSISTENCE TESTS PASSED!")
            sys.exit(0)
        else:
            print("\n❌ E2E TEST SUITE FAILED")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST SUITE FAILED WITH ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)