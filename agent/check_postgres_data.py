#!/usr/bin/env python3
"""Check what data was persisted to PostgreSQL."""
import psycopg2
from psycopg2.extras import RealDictCursor
import json

DB_CONFIG = {
    "host": "127.0.0.1",
    "port": 9500,
    "database": "core",
    "user": "2w9a6",
    "password": "local"
}

def check_data():
    conn = psycopg2.connect(**DB_CONFIG)
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    print("\n" + "="*70)
    print("📊 POSTGRESQL PERSISTENCE DATA CHECK")
    print("="*70)
    
    # Check entities
    cursor.execute("""
        SELECT entity_id, entity_type, workflow_id, workflow_type, data
        FROM persistence.workflow_entities 
        ORDER BY created_at DESC
        LIMIT 10
    """)
    entities = cursor.fetchall()
    
    print(f"\n✅ Found {len(entities)} entities (showing first 10):")
    for entity in entities:
        # data is already a dict from JSONB
        data = entity["data"] if entity["data"] else {}
        print(f"\n  Entity: {entity['entity_id']}")
        print(f"    Type: {entity['entity_type']}")
        print(f"    Workflow: {entity['workflow_id']}")
        print(f"    Data: {json.dumps(data, indent=6)}")
    
    # Check lifecycle events
    cursor.execute("""
        SELECT event_type, workflow_id, workflow_type, task_queue, metadata
        FROM persistence.workflow_lifecycle
        ORDER BY created_at DESC
        LIMIT 10
    """)
    events = cursor.fetchall()
    
    print(f"\n✅ Found {len(events)} lifecycle events (showing first 10):")
    for event in events:
        # metadata is already a dict from JSONB
        metadata = event["metadata"] if event["metadata"] else {}
        print(f"\n  Event: {event['event_type']}")
        print(f"    Workflow: {event['workflow_id']}")
        print(f"    Type: {event['workflow_type']}")
        print(f"    Task Queue: {event['task_queue']}")
        if metadata:
            print(f"    Metadata: {json.dumps(metadata, indent=6)}")
    
    # Summary stats
    cursor.execute("SELECT COUNT(*) FROM persistence.workflow_entities")
    total_entities = cursor.fetchone()["count"]
    
    cursor.execute("SELECT COUNT(*) FROM persistence.workflow_lifecycle")
    total_events = cursor.fetchone()["count"]
    
    cursor.execute("""
        SELECT entity_type, COUNT(*) as count 
        FROM persistence.workflow_entities 
        GROUP BY entity_type
    """)
    entity_types = cursor.fetchall()
    
    print("\n" + "="*70)
    print("📈 SUMMARY:")
    print("="*70)
    print(f"Total Entities: {total_entities}")
    print(f"Total Lifecycle Events: {total_events}")
    print("\nEntity Types:")
    for et in entity_types:
        print(f"  - {et['entity_type']}: {et['count']}")
    
    cursor.close()
    conn.close()

if __name__ == "__main__":
    check_data()