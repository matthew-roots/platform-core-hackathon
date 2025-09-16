#!/usr/bin/env python3
"""
Simplified end-to-end test with a working persistence collector.
This demonstrates the complete flow with actual database writes.
"""
import asyncio
import sys
import os
import json
import sqlite3
from datetime import timedelta
from typing import List, Dict, Any
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from core.base_worker import create_persistence_enabled_worker

# Simple SQLite database for testing
DB_PATH = "/tmp/e2e_persistence_simple.db"


def init_database():
    """Initialize SQLite database."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS entities (
            id TEXT PRIMARY KEY,
            entity_type TEXT,
            workflow_id TEXT,
            data TEXT,
            created_at TEXT
        )
    """)
    
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS lifecycle_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_type TEXT,
            workflow_id TEXT,
            created_at TEXT
        )
    """)
    
    # Clear existing data
    cursor.execute("DELETE FROM entities")
    cursor.execute("DELETE FROM lifecycle_events")
    
    conn.commit()
    conn.close()
    print(f"✓ Database initialized at {DB_PATH}")


@activity.defn
async def persist_entities_to_db(data: dict) -> str:
    """Activity that writes entities to database."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    entities = data.get("entities", [])
    workflow_id = data.get("context", {}).get("workflow_id", "unknown")
    
    for entity in entities:
        cursor.execute("""
            INSERT OR REPLACE INTO entities (id, entity_type, workflow_id, data, created_at)
            VALUES (?, ?, ?, ?, datetime('now'))
        """, (
            entity.get("id", "unknown"),
            entity.get("type", "unknown"),
            workflow_id,
            json.dumps(entity)
        ))
    
    conn.commit()
    conn.close()
    
    return f"Persisted {len(entities)} entities"


@activity.defn
async def persist_lifecycle_to_db(data: dict) -> str:
    """Activity that writes lifecycle events to database."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("""
        INSERT INTO lifecycle_events (event_type, workflow_id, created_at)
        VALUES (?, ?, datetime('now'))
    """, (
        data.get("event_type", "unknown"),
        data.get("workflow_id", "unknown")
    ))
    
    conn.commit()
    conn.close()
    
    return f"Persisted lifecycle event: {data.get('event_type')}"


@workflow.defn
class SimplePersistenceWorkflow:
    """Simple collector workflow that actually persists to database."""
    
    def __init__(self):
        self.entity_count = 0
        self.lifecycle_count = 0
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
            "entities_persisted": self.entity_count,
            "lifecycle_events_persisted": self.lifecycle_count
        }
    
    @workflow.signal
    async def persist_entities(self, data: dict) -> None:
        """Receive entities and persist to database."""
        entities = data.get("entities", [])
        print(f"COLLECTOR: Received {len(entities)} entities, persisting to database...")
        
        # Call activity to persist
        result = await workflow.execute_activity(
            persist_entities_to_db,
            data,
            start_to_close_timeout=timedelta(seconds=10)
        )
        
        self.entity_count += len(entities)
        print(f"COLLECTOR: {result}")
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Receive lifecycle events and persist to database."""
        print(f"COLLECTOR: Received lifecycle event: {data.get('event_type')}, persisting...")
        
        # Call activity to persist
        result = await workflow.execute_activity(
            persist_lifecycle_to_db,
            data,
            start_to_close_timeout=timedelta(seconds=10)
        )
        
        self.lifecycle_count += 1
        print(f"COLLECTOR: {result}")
    
    @workflow.signal
    async def stop(self) -> None:
        """Stop the collector."""
        self.running = False


@activity.defn
async def process_data(name: str) -> str:
    """Simple activity."""
    await asyncio.sleep(0.1)
    return f"Processed: {name}"


@workflow.defn
class DataWorkflow:
    """Workflow that generates entities."""
    
    @workflow.run
    async def run(self, dataset: str) -> dict:
        """Generate test data."""
        
        result = await workflow.execute_activity(
            process_data,
            dataset,
            start_to_close_timeout=timedelta(seconds=10)
        )
        
        # Return data with entities
        return {
            "result": result,
            "items": [
                {"id": f"item-{dataset}-1", "type": "item", "name": dataset},
                {"id": f"item-{dataset}-2", "type": "item", "name": f"{dataset}_alt"}
            ],
            "documents": [
                {"id": f"doc-{dataset}", "type": "document", "title": f"Doc {dataset}"}
            ],
            "fields": [
                {"id": f"field-{dataset}", "type": "field", "key": "status", "value": "done"}
            ]
        }


def check_database():
    """Check database contents."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("SELECT COUNT(*) FROM entities")
    entity_count = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM lifecycle_events")
    lifecycle_count = cursor.fetchone()[0]
    
    # Get samples
    cursor.execute("SELECT id, entity_type, workflow_id FROM entities LIMIT 5")
    entities = cursor.fetchall()
    
    cursor.execute("SELECT event_type, workflow_id FROM lifecycle_events LIMIT 5")
    events = cursor.fetchall()
    
    conn.close()
    
    return {
        "entity_count": entity_count,
        "lifecycle_count": lifecycle_count,
        "sample_entities": entities,
        "sample_events": events
    }


async def run_e2e_test():
    """Run the end-to-end test."""
    
    print("\n" + "="*70)
    print("🔬 SIMPLIFIED E2E TEST: Complete Persistence Pipeline")
    print("="*70)
    
    init_database()
    
    # Connect to Temporal
    print("\n1. Connecting to Temporal...")
    client = await Client.connect("localhost:7233")
    print("   ✓ Connected")
    
    # Create persistence collector worker
    print("\n2. Creating persistence collector worker...")
    collector_worker = Worker(
        client=client,
        task_queue="collector-queue",
        workflows=[SimplePersistenceWorkflow],
        activities=[persist_entities_to_db, persist_lifecycle_to_db]
    )
    
    # Create data worker with interceptors
    print("\n3. Creating data worker with persistence interceptors...")
    import time
    timestamp = int(time.time())
    persistence_workflow_id = f"simple-persistence-workflow-{timestamp}"
    
    data_worker = create_persistence_enabled_worker(
        client=client,
        task_queue="data-queue",
        workflows=[DataWorkflow],
        activities=[process_data],
        service_domain="e2e-test",
        persistence_workflow_id=persistence_workflow_id,
        persistence_workflow_class="SimplePersistenceWorkflow",
        persistence_workflow_task_queue="collector-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    # Start workers
    print("\n4. Starting workers...")
    async with collector_worker, data_worker:
        print("   ✓ Workers running")
        
        # Start persistence workflow
        print("\n5. Starting persistence workflow...")
        # Use the same ID that was used when creating the data worker
        persistence_handle = await client.start_workflow(
            SimplePersistenceWorkflow.run,
            id=persistence_workflow_id,
            task_queue="collector-queue"
        )
        print("   ✓ Persistence workflow started")
        
        await asyncio.sleep(1)
        
        # Run data workflows
        print("\n6. Running data workflows...")
        import time
        timestamp = int(time.time())
        for i in range(5):
            handle = await client.start_workflow(
                DataWorkflow.run,
                f"dataset-{i+1}",
                id=f"data-workflow-{timestamp}-{i+1}",
                task_queue="data-queue"
            )
            result = await handle.result()
            print(f"   ✓ Data workflow {i+1} completed")
        
        # Wait for persistence
        print("\n7. Waiting for database writes...")
        await asyncio.sleep(3)
        
        # Stop persistence workflow
        print("\n8. Stopping persistence workflow...")
        await persistence_handle.signal("stop")
        persistence_result = await persistence_handle.result()
        
        # Check database
        print("\n9. Checking database...")
        db_contents = check_database()
        
        # Display results
        print("\n" + "="*70)
        print("📊 DATABASE RESULTS:")
        print("="*70)
        print(f"Entities in database: {db_contents['entity_count']}")
        print(f"Lifecycle events in database: {db_contents['lifecycle_count']}")
        
        if db_contents['sample_entities']:
            print("\nSample entities:")
            for entity in db_contents['sample_entities']:
                print(f"  - {entity[0]} (type: {entity[1]}, workflow: {entity[2]})")
        
        if db_contents['sample_events']:
            print("\nSample lifecycle events:")
            for event in db_contents['sample_events']:
                print(f"  - {event[0]} (workflow: {event[1]})")
        
        # Validate
        if db_contents['entity_count'] > 0 and db_contents['lifecycle_count'] > 0:
            print("\n✅ E2E SUCCESS!")
            print(f"   - {db_contents['entity_count']} entities persisted to database")
            print(f"   - {db_contents['lifecycle_count']} lifecycle events persisted")
            print(f"   - Database: {DB_PATH}")
            
            # Show you can query the database
            print("\n📝 You can inspect the database with:")
            print(f"   sqlite3 {DB_PATH} 'SELECT * FROM entities;'")
            print(f"   sqlite3 {DB_PATH} 'SELECT * FROM lifecycle_events;'")
            
            return True
        else:
            print("\n❌ E2E FAILED: No data in database")
            return False


if __name__ == "__main__":
    try:
        result = asyncio.run(run_e2e_test())
        if result:
            print("\n🎉 END-TO-END TEST PASSED!")
            sys.exit(0)
        else:
            print("\n❌ END-TO-END TEST FAILED")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)