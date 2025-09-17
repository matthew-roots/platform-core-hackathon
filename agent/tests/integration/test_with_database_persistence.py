#!/usr/bin/env python3
"""
Test that actually writes persistence data to a database.
This demonstrates the complete flow: entity detection → signaling → database storage.
"""
import asyncio
import sys
import os
import json
import sqlite3
from datetime import datetime, timedelta
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from core.base_worker import create_persistence_enabled_worker


# Simple SQLite database for testing
DB_PATH = "/tmp/persistence_test.db"


def init_database():
    """Initialize a simple SQLite database for testing."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Create tables
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS entities (
            id TEXT PRIMARY KEY,
            entity_type TEXT,
            entity_id TEXT,
            data TEXT,
            workflow_id TEXT,
            created_at TIMESTAMP
        )
    """)
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS lifecycle_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_type TEXT,
            workflow_id TEXT,
            workflow_type TEXT,
            task_queue TEXT,
            created_at TIMESTAMP
        )
    """)
    
    # Clear existing data
    cursor.execute("DELETE FROM entities")
    cursor.execute("DELETE FROM lifecycle_events")
    
    conn.commit()
    conn.close()
    print("✓ Database initialized at", DB_PATH)


@activity.defn
async def persist_to_database(data_type: str, data: dict) -> str:
    """Activity that actually writes to the database."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    try:
        if data_type == "entities":
            # Write entities to database
            entities = data.get("entities", [])
            for entity in entities:
                cursor.execute("""
                    INSERT OR REPLACE INTO entities (id, entity_type, entity_id, data, workflow_id, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (
                    f"{entity.get('type', 'unknown')}_{entity.get('id', 'unknown')}",
                    entity.get("type", "unknown"),
                    entity.get("id", "unknown"),
                    json.dumps(entity),
                    data.get("workflow_id", "unknown"),
                    datetime.now()
                ))
            conn.commit()
            return f"Persisted {len(entities)} entities to database"
            
        elif data_type == "lifecycle":
            # Write lifecycle event to database
            cursor.execute("""
                INSERT INTO lifecycle_events (event_type, workflow_id, workflow_type, task_queue, created_at)
                VALUES (?, ?, ?, ?, ?)
            """, (
                data.get("event_type", "unknown"),
                data.get("workflow_id", "unknown"),
                data.get("workflow_type", "unknown"),
                data.get("task_queue", "unknown"),
                datetime.now()
            ))
            conn.commit()
            return f"Persisted lifecycle event: {data.get('event_type')}"
            
    finally:
        conn.close()


@activity.defn
async def process_item(name: str) -> str:
    """Simple processing activity."""
    await asyncio.sleep(0.1)
    return f"Processed: {name}"


@workflow.defn
class DataWorkflow:
    """Workflow that produces data to be persisted."""
    
    @workflow.run
    async def run(self, item_name: str) -> dict:
        """Process item and return entities."""
        
        # Execute processing activity
        result = await workflow.execute_activity(
            process_item,
            args=[item_name],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"process_item_{item_name}"
        )
        
        # Return structured data with entities
        return {
            "status": "success",
            "activity_result": result,
            "items": [
                {"id": f"item-{item_name}-1", "name": item_name, "type": "primary"},
                {"id": f"item-{item_name}-2", "name": f"{item_name}_secondary", "type": "secondary"}
            ],
            "documents": [
                {"id": f"doc-{item_name}", "title": f"Document: {item_name}", "pages": 10}
            ],
            "fields": [
                {"id": f"field-{item_name}-status", "key": "status", "value": "complete"},
                {"id": f"field-{item_name}-count", "key": "count", "value": "2"}
            ]
        }


@workflow.defn
class DatabasePersistenceWorkflow:
    """Collector workflow that actually persists to database."""
    
    def __init__(self):
        self.entities_persisted = 0
        self.lifecycle_persisted = 0
        self.running = True
    
    @workflow.run
    async def run(self) -> dict:
        """Run the persistence collector."""
        # Wait for stop signal
        await workflow.wait_condition(
            lambda: not self.running,
            timeout=timedelta(seconds=30)
        )
        
        return {
            "entities_persisted": self.entities_persisted,
            "lifecycle_events_persisted": self.lifecycle_persisted,
            "success": self.entities_persisted > 0
        }
    
    @workflow.signal
    async def persist_entities(self, data: dict) -> None:
        """Receive entities and persist to database."""
        print(f"COLLECTOR: Persisting {len(data.get('entities', []))} entities to database...")
        
        # Execute database activity
        result = await workflow.execute_activity(
            persist_to_database,
            args=["entities", data],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id="persist_entities_to_db"
        )
        
        self.entities_persisted += len(data.get('entities', []))
        print(f"COLLECTOR: {result}")
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Receive lifecycle events and persist to database."""
        print(f"COLLECTOR: Persisting lifecycle event: {data.get('event_type')}")
        
        # Execute database activity
        result = await workflow.execute_activity(
            persist_to_database,
            args=["lifecycle", data],
            start_to_close_timeout=timedelta(seconds=10),
            activity_id=f"persist_lifecycle_{data.get('event_type', 'unknown')}"
        )
        
        self.lifecycle_persisted += 1
        print(f"COLLECTOR: {result}")
    
    @workflow.signal
    async def stop(self) -> None:
        """Stop the collector."""
        self.running = False


def check_database_contents():
    """Check what was actually written to the database."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Count entities
    cursor.execute("SELECT COUNT(*) FROM entities")
    entity_count = cursor.fetchone()[0]
    
    # Get entity types
    cursor.execute("SELECT entity_type, COUNT(*) FROM entities GROUP BY entity_type")
    entity_types = cursor.fetchall()
    
    # Count lifecycle events
    cursor.execute("SELECT COUNT(*) FROM lifecycle_events")
    lifecycle_count = cursor.fetchone()[0]
    
    # Get lifecycle event types
    cursor.execute("SELECT event_type, COUNT(*) FROM lifecycle_events GROUP BY event_type")
    lifecycle_types = cursor.fetchall()
    
    # Get sample entities
    cursor.execute("SELECT entity_type, entity_id, workflow_id FROM entities LIMIT 5")
    sample_entities = cursor.fetchall()
    
    conn.close()
    
    return {
        "entity_count": entity_count,
        "entity_types": entity_types,
        "lifecycle_count": lifecycle_count,
        "lifecycle_types": lifecycle_types,
        "sample_entities": sample_entities
    }


async def test_database_persistence():
    """Test the complete persistence flow with database storage."""
    
    print("\n" + "="*60)
    print("🔍 TESTING: Complete persistence flow with DATABASE storage")
    print("="*60)
    
    # Initialize database
    init_database()
    
    # Connect to Temporal server
    print("\n1. Connecting to Temporal server...")
    client = await Client.connect("localhost:7233")
    print("   ✓ Connected to Temporal server")
    
    # Create database persistence worker (without interceptors)
    print("\n2. Creating database persistence worker...")
    persistence_worker = Worker(
        client=client,
        task_queue="db-persistence-queue",
        workflows=[DatabasePersistenceWorkflow],
        activities=[persist_to_database]
    )
    
    # Create data processing worker (with persistence interceptors)
    print("\n3. Creating data processing worker with interceptors...")
    data_worker = create_persistence_enabled_worker(
        client=client,
        task_queue="data-processing-queue",
        workflows=[DataWorkflow],
        activities=[process_item],
        service_domain="data-service",
        persistence_workflow_id="db-persistence-workflow",
        persistence_workflow_class="DatabasePersistenceWorkflow",
        persistence_workflow_task_queue="db-persistence-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    # Start workers
    print("\n4. Starting workers...")
    async with persistence_worker, data_worker:
        print("   ✓ Workers started")
        
        # Start persistence workflow
        print("\n5. Starting database persistence workflow...")
        persistence_handle = await client.start_workflow(
            DatabasePersistenceWorkflow.run,
            id="db-persistence-workflow",
            task_queue="db-persistence-queue"
        )
        print("   ✓ Persistence workflow started")
        
        # Wait for it to be ready
        await asyncio.sleep(1)
        
        # Run data workflows
        print("\n6. Running data workflow...")
        handles = []
        for i in range(5):
            handle = await client.start_workflow(
                DataWorkflow.run,
                f"dataset-{i+1}",
                id=f"data-workflow-{i+1}",
                task_queue="data-processing-queue"
            )
            handles.append(handle)
            print(f"   ✓ Started data workflow {i+1}")
        
        # Wait for completion
        print("\n7. Waiting for workflows to complete...")
        for i, handle in enumerate(handles):
            result = await handle.result()
            print(f"   ✓ Data workflow {i+1} completed")
        
        # Give time for database writes
        print("\n8. Waiting for database persistence...")
        await asyncio.sleep(3)
        
        # Stop persistence workflow
        print("\n9. Stopping persistence workflow...")
        await persistence_handle.signal("stop")
        persistence_result = await persistence_handle.result()
        
        # Check database
        print("\n10. Checking database contents...")
        db_contents = check_database_contents()
        
        # Display results
        print("\n" + "="*60)
        print("📊 DATABASE PERSISTENCE RESULTS:")
        print("="*60)
        print(f"Entities in database: {db_contents['entity_count']}")
        print(f"Entity types: {db_contents['entity_types']}")
        print(f"Lifecycle events in database: {db_contents['lifecycle_count']}")
        print(f"Lifecycle types: {db_contents['lifecycle_types']}")
        print(f"\nSample entities:")
        for entity in db_contents['sample_entities']:
            print(f"  - Type: {entity[0]}, ID: {entity[1]}, Workflow: {entity[2]}")
        
        if db_contents['entity_count'] > 0 and db_contents['lifecycle_count'] > 0:
            print("\n✅ SUCCESS: Data successfully persisted to database!")
            print(f"   - {db_contents['entity_count']} entities written to database")
            print(f"   - {db_contents['lifecycle_count']} lifecycle events written to database")
            print(f"   - Database location: {DB_PATH}")
            return True
        else:
            print("\n❌ FAILURE: No data in database")
            return False


if __name__ == "__main__":
    try:
        result = asyncio.run(test_database_persistence())
        if result:
            print("\n✅ COMPLETE SUCCESS: Persistence pipeline works end-to-end!")
            print("   Entity Detection → Signaling → Database Storage")
            sys.exit(0)
        else:
            print("\n❌ TEST FAILED: Data not persisted")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED WITH ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)