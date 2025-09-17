#!/usr/bin/env python3
"""
End-to-end test with PostgreSQL database persistence.
This test demonstrates the complete flow with real database writes.
"""
import asyncio
import sys
import os
import json
import psycopg2
from psycopg2.extras import RealDictCursor
from datetime import timedelta
from typing import List, Dict, Any
sys.path.insert(0, "/Users/peteraleksa/repos/platform-core/agent")

from temporalio.client import Client
from temporalio import workflow, activity
from temporalio.worker import Worker
from core.base_worker import create_persistence_enabled_worker

# PostgreSQL connection - using Encore dev database
DB_CONFIG = {
    "host": "127.0.0.1",
    "port": 9500,
    "database": "core",
    "user": "2w9a6",
    "password": "shadow-d2ns6loa7g8no9e7ifqg"
}

# Try alternative Encore configurations
ALTERNATIVE_CONFIGS = [
    {"host": "localhost", "port": 9500, "database": "core", "user": "2w9a6", "password": "local"},
    {"host": "127.0.0.1", "port": 5432, "database": "core", "user": "postgres", "password": ""},
    {"host": "localhost", "port": 5432, "database": "core", "user": "postgres", "password": "postgres"},
]


def get_db_connection():
    """Try to connect to PostgreSQL with various configurations."""
    # First try the main config
    try:
        conn = psycopg2.connect(**DB_CONFIG)
        print(f"✓ Connected to PostgreSQL at {DB_CONFIG['host']}:{DB_CONFIG['port']}")
        return conn
    except Exception as e:
        pass
    
    # Try alternatives
    for config in ALTERNATIVE_CONFIGS:
        try:
            conn = psycopg2.connect(**config)
            print(f"✓ Connected to PostgreSQL at {config['host']}:{config['port']}")
            return conn
        except:
            continue
    
    # If all fail, raise error
    raise Exception("Could not connect to PostgreSQL. Please check database configuration.")


def init_database():
    """Initialize PostgreSQL tables for testing."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        # Create schema if it doesn't exist
        cursor.execute("CREATE SCHEMA IF NOT EXISTS persistence")
        
        # Create tables in persistence schema
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS persistence.workflow_entities (
                id SERIAL PRIMARY KEY,
                entity_id TEXT NOT NULL,
                entity_type TEXT NOT NULL,
                workflow_id TEXT,
                workflow_type TEXT,
                data JSONB,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS persistence.workflow_lifecycle (
                id SERIAL PRIMARY KEY,
                event_type TEXT NOT NULL,
                workflow_id TEXT NOT NULL,
                workflow_type TEXT,
                task_queue TEXT,
                metadata JSONB,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        
        # Clear existing test data
        cursor.execute("DELETE FROM persistence.workflow_entities WHERE workflow_id LIKE 'data-workflow-%'")
        cursor.execute("DELETE FROM persistence.workflow_lifecycle WHERE workflow_id LIKE 'data-workflow-%'")
        
        conn.commit()
        print("✓ Database tables initialized in PostgreSQL")
        
    finally:
        cursor.close()
        conn.close()


@activity.defn
async def persist_entities_to_postgres(data: dict) -> str:
    """Activity that writes entities to PostgreSQL."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        entities = data.get("entities", [])
        context = data.get("context", {})
        workflow_id = context.get("workflow_id", "unknown")
        workflow_type = context.get("workflow_type", "unknown")
        
        for entity in entities:
            # Extract the actual entity_id and entity_type from the entity data
            entity_id = entity.get("entity_id", entity.get("id", "unknown"))
            entity_type = entity.get("entity_type", entity.get("type", "unknown"))
            
            cursor.execute("""
                INSERT INTO persistence.workflow_entities 
                (entity_id, entity_type, workflow_id, workflow_type, data)
                VALUES (%s, %s, %s, %s, %s)
            """, (
                entity_id,
                entity_type,
                workflow_id,
                workflow_type,
                json.dumps(entity)
            ))
        
        conn.commit()
        return f"Persisted {len(entities)} entities to PostgreSQL"
        
    finally:
        cursor.close()
        conn.close()


@activity.defn
async def persist_lifecycle_to_postgres(data: dict) -> str:
    """Activity that writes lifecycle events to PostgreSQL."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute("""
            INSERT INTO persistence.workflow_lifecycle 
            (event_type, workflow_id, workflow_type, task_queue, metadata)
            VALUES (%s, %s, %s, %s, %s)
        """, (
            data.get("event_type", "unknown"),
            data.get("workflow_id", "unknown"),
            data.get("workflow_type"),
            data.get("task_queue"),
            json.dumps(data.get("data", {}))
        ))
        
        conn.commit()
        return f"Persisted lifecycle event: {data.get('event_type')}"
        
    finally:
        cursor.close()
        conn.close()


@workflow.defn
class PostgresPersistenceWorkflow:
    """Collector workflow that persists to PostgreSQL."""
    
    def __init__(self):
        self.entity_count = 0
        self.lifecycle_count = 0
        self.running = True
    
    @workflow.run
    async def run(self) -> dict:
        """Run the persistence collector."""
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
        """Receive entities and persist to PostgreSQL."""
        entities = data.get("entities", [])
        print(f"COLLECTOR: Received {len(entities)} entities, persisting to PostgreSQL...")
        
        result = await workflow.execute_activity(
            persist_entities_to_postgres,
            data,
            start_to_close_timeout=timedelta(seconds=10)
        )
        
        self.entity_count += len(entities)
        print(f"COLLECTOR: {result}")
    
    @workflow.signal
    async def track_lifecycle(self, data: dict) -> None:
        """Receive lifecycle events and persist to PostgreSQL."""
        print(f"COLLECTOR: Received lifecycle event: {data.get('event_type')}, persisting to PostgreSQL...")
        
        result = await workflow.execute_activity(
            persist_lifecycle_to_postgres,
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
        
        return {
            "result": result,
            "items": [
                {"id": f"item-{dataset}-1", "type": "item", "name": dataset},
                {"id": f"item-{dataset}-2", "type": "item", "name": f"{dataset}_backup"}
            ],
            "documents": [
                {"id": f"doc-{dataset}", "type": "document", "title": f"Document: {dataset}"}
            ],
            "fields": [
                {"id": f"field-{dataset}-status", "type": "field", "key": "status", "value": "complete"},
                {"id": f"field-{dataset}-count", "type": "field", "key": "count", "value": "5"}
            ]
        }


def check_postgres_database():
    """Check PostgreSQL database contents."""
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    try:
        # Count entities
        cursor.execute("SELECT COUNT(*) as count FROM persistence.workflow_entities")
        entity_count = cursor.fetchone()["count"]
        
        # Count lifecycle events
        cursor.execute("SELECT COUNT(*) as count FROM persistence.workflow_lifecycle")
        lifecycle_count = cursor.fetchone()["count"]
        
        # Get sample entities
        cursor.execute("""
            SELECT entity_id, entity_type, workflow_id 
            FROM persistence.workflow_entities 
            ORDER BY created_at DESC
            LIMIT 5
        """)
        entities = cursor.fetchall()
        
        # Get sample lifecycle events
        cursor.execute("""
            SELECT event_type, workflow_id, workflow_type 
            FROM persistence.workflow_lifecycle 
            ORDER BY created_at DESC
            LIMIT 5
        """)
        events = cursor.fetchall()
        
        return {
            "entity_count": entity_count,
            "lifecycle_count": lifecycle_count,
            "sample_entities": entities,
            "sample_events": events
        }
        
    finally:
        cursor.close()
        conn.close()


async def run_postgres_e2e_test():
    """Run the end-to-end test with PostgreSQL."""
    
    print("\n" + "="*70)
    print("🐘 POSTGRESQL E2E TEST: Complete Persistence Pipeline")
    print("="*70)
    
    try:
        init_database()
    except Exception as e:
        print(f"❌ Could not initialize database: {e}")
        print("\nPlease ensure PostgreSQL is running and accessible.")
        print("You may need to run: make dev (in platform-core directory)")
        return False
    
    # Connect to Temporal
    print("\n1. Connecting to Temporal...")
    client = await Client.connect("localhost:7233")
    print("   ✓ Connected")
    
    # Generate unique IDs for this test run
    import time
    timestamp = int(time.time())
    persistence_workflow_id = f"postgres-persistence-{timestamp}"
    
    # Create persistence collector worker
    print("\n2. Creating PostgreSQL persistence collector worker...")
    collector_worker = Worker(
        client=client,
        task_queue="postgres-collector-queue",
        workflows=[PostgresPersistenceWorkflow],
        activities=[persist_entities_to_postgres, persist_lifecycle_to_postgres]
    )
    
    # Create data worker with interceptors
    print("\n3. Creating data worker with persistence interceptors...")
    data_worker = create_persistence_enabled_worker(
        client=client,
        task_queue="postgres-data-queue",
        workflows=[DataWorkflow],
        activities=[process_data],
        service_domain="postgres-e2e-test",
        persistence_workflow_id=persistence_workflow_id,
        persistence_workflow_class="PostgresPersistenceWorkflow",
        persistence_workflow_task_queue="postgres-collector-queue",
        enable_entity_detection=True,
        enable_lifecycle_tracking=True
    )
    
    # Start workers
    print("\n4. Starting workers...")
    async with collector_worker, data_worker:
        print("   ✓ Workers running")
        
        # Start persistence workflow
        print("\n5. Starting PostgreSQL persistence workflow...")
        persistence_handle = await client.start_workflow(
            PostgresPersistenceWorkflow.run,
            id=persistence_workflow_id,
            task_queue="postgres-collector-queue"
        )
        print("   ✓ Persistence workflow started")
        
        await asyncio.sleep(1)
        
        # Run data workflows
        print("\n6. Running data workflow...")
        for i in range(5):
            handle = await client.start_workflow(
                DataWorkflow.run,
                f"dataset-{i+1}",
                id=f"data-workflow-{timestamp}-{i+1}",
                task_queue="postgres-data-queue"
            )
            result = await handle.result()
            print(f"   ✓ Data workflow {i+1} completed")
        
        # Wait for persistence
        print("\n7. Waiting for PostgreSQL writes...")
        await asyncio.sleep(3)
        
        # Stop persistence workflow
        print("\n8. Stopping persistence workflow...")
        await persistence_handle.signal("stop")
        persistence_result = await persistence_handle.result()
        
        # Check database
        print("\n9. Checking PostgreSQL database...")
        db_contents = check_postgres_database()
        
        # Display results
        print("\n" + "="*70)
        print("🐘 POSTGRESQL DATABASE RESULTS:")
        print("="*70)
        print(f"Entities in database: {db_contents['entity_count']}")
        print(f"Lifecycle events in database: {db_contents['lifecycle_count']}")
        
        if db_contents['sample_entities']:
            print("\nSample entities in PostgreSQL:")
            for entity in db_contents['sample_entities']:
                print(f"  - {entity['entity_id']} (type: {entity['entity_type']}, workflow: {entity['workflow_id']})")
        
        if db_contents['sample_events']:
            print("\nSample lifecycle events in PostgreSQL:")
            for event in db_contents['sample_events']:
                print(f"  - {event['event_type']} (workflow: {event['workflow_id']}, type: {event['workflow_type']})")
        
        # Validate
        if db_contents['entity_count'] > 0 and db_contents['lifecycle_count'] > 0:
            print("\n✅ POSTGRESQL E2E SUCCESS!")
            print(f"   - {db_contents['entity_count']} entities persisted to PostgreSQL")
            print(f"   - {db_contents['lifecycle_count']} lifecycle events persisted to PostgreSQL")
            print("\n📝 You can query PostgreSQL directly:")
            print("   psql -d core -c 'SELECT * FROM persistence.workflow_entities;'")
            print("   psql -d core -c 'SELECT * FROM persistence.workflow_lifecycle;'")
            
            return True
        else:
            print("\n❌ POSTGRESQL E2E FAILED: No data in database")
            return False


if __name__ == "__main__":
    # Check if psycopg2 is installed
    try:
        import psycopg2
    except ImportError:
        print("❌ psycopg2 not installed. Installing...")
        os.system("pip install psycopg2-binary")
        import psycopg2
    
    try:
        result = asyncio.run(run_postgres_e2e_test())
        if result:
            print("\n🎉 POSTGRESQL END-TO-END TEST PASSED!")
            sys.exit(0)
        else:
            print("\n❌ POSTGRESQL END-TO-END TEST FAILED")
            sys.exit(1)
    except Exception as e:
        print(f"\n❌ TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)