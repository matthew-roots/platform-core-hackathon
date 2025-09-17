#!/usr/bin/env python3
"""
Quick script to check database contents for flow and step executions.
"""
import psycopg2
from psycopg2.extras import RealDictCursor

def check_database():
    conn = psycopg2.connect(
        host="127.0.0.1",
        port=9500,
        database="core",
        user="2w9a6",
        password="shadow-d2ns6loa7g8no9e7ifqg"
    )
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    print("=== DATABASE CONTENT CHECK ===")
    
    # Check flow executions
    cursor.execute("SELECT COUNT(*) as count FROM workflows.flow_executions")
    flow_count = cursor.fetchone()['count']
    print(f"Flow executions: {flow_count}")
    
    # Check step executions  
    cursor.execute("SELECT COUNT(*) as count FROM workflows.step_executions")
    step_count = cursor.fetchone()['count']
    print(f"Step executions: {step_count}")
    
    # Check work items
    cursor.execute("SELECT COUNT(*) as count FROM item.items")
    items_count = cursor.fetchone()['count']
    print(f"Work items: {items_count}")
    
    # Check documents
    cursor.execute("SELECT COUNT(*) as count FROM workflows.documents")
    docs_count = cursor.fetchone()['count']
    print(f"Documents: {docs_count}")
    
    # Check fields
    cursor.execute("SELECT COUNT(*) as count FROM workflows.fields")
    fields_count = cursor.fetchone()['count']
    print(f"Fields: {fields_count}")
    
    # Show recent flow executions
    print("\n=== RECENT FLOW EXECUTIONS ===")
    cursor.execute("""
        SELECT id, status, temporal_workflow_id, started_at 
        FROM workflows.flow_executions 
        ORDER BY started_at DESC 
        LIMIT 5
    """)
    for row in cursor.fetchall():
        print(f"  {row['id'][:8]}... | {row['status']} | {row['temporal_workflow_id'][:20] if row['temporal_workflow_id'] else 'None'}... | {row['started_at']}")
    
    # Show recent step executions
    print("\n=== RECENT STEP EXECUTIONS ===")
    cursor.execute("""
        SELECT id, step_name, status, started_at 
        FROM workflows.step_executions 
        ORDER BY started_at DESC 
        LIMIT 5
    """)
    for row in cursor.fetchall():
        print(f"  {row['id'][:8]}... | {row['step_name']} | {row['status']} | {row['started_at']}")
    
    # Show recent work items (last 10 minutes)
    print("\n=== RECENT WORK ITEMS (last 10 minutes) ===")
    cursor.execute("""
        SELECT id, type, status, created_at 
        FROM item.items 
        WHERE created_at > NOW() - INTERVAL '10 minutes'
        ORDER BY created_at DESC 
        LIMIT 5
    """)
    for row in cursor.fetchall():
        print(f"  {row['id'][:8]}... | {row['type']} | {row['status']} | {row['created_at']}")
    
    cursor.close()
    conn.close()

if __name__ == "__main__":
    try:
        check_database()
    except Exception as e:
        print(f"Error: {e}")