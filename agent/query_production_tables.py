#!/usr/bin/env python3
"""Query production tables to see persisted data."""

import psycopg2
from psycopg2.extras import RealDictCursor
import json

conn = psycopg2.connect(
    host="127.0.0.1",
    port=9500,
    database="core",
    user="2w9a6",
    password="local"
)
cursor = conn.cursor(cursor_factory=RealDictCursor)

print("\n" + "="*70)
print("PRODUCTION TABLE DATA QUERY")
print("="*70)

# Check work_items table
cursor.execute("""
    SELECT COUNT(*) as count FROM workflows.work_items 
    WHERE created_at > NOW() - INTERVAL '10 minutes'
""")
work_items_count = cursor.fetchone()['count']
print(f"\nwork_items table: {work_items_count} records (last 10 min)")

if work_items_count > 0:
    cursor.execute("""
        SELECT id, external_id, type, status, created_at
        FROM workflows.work_items
        WHERE created_at > NOW() - INTERVAL '10 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    items = cursor.fetchall()
    for item in items:
        print(f"  - {item['external_id']} (type: {item['type']}, status: {item['status']})")

# Check documents table
cursor.execute("""
    SELECT COUNT(*) as count FROM workflows.documents
    WHERE created_at > NOW() - INTERVAL '10 minutes'
""")
documents_count = cursor.fetchone()['count']
print(f"\ndocuments table: {documents_count} records (last 10 min)")

if documents_count > 0:
    cursor.execute("""
        SELECT id, name, type, status, created_at
        FROM workflows.documents
        WHERE created_at > NOW() - INTERVAL '10 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    docs = cursor.fetchall()
    for doc in docs:
        print(f"  - {doc['name']} (type: {doc['type']}, status: {doc['status']})")

# Check fields table
cursor.execute("""
    SELECT COUNT(*) as count FROM workflows.fields
    WHERE created_at > NOW() - INTERVAL '10 minutes'
""")
fields_count = cursor.fetchone()['count']
print(f"\nfields table: {fields_count} records (last 10 min)")

if fields_count > 0:
    cursor.execute("""
        SELECT id, name, value, field_type, created_at
        FROM workflows.fields
        WHERE created_at > NOW() - INTERVAL '10 minutes'
        ORDER BY created_at DESC
        LIMIT 5
    """)
    fields = cursor.fetchall()
    for field in fields:
        print(f"  - {field['name']}: {field['value']} (type: {field['field_type']})")

# Check flow_executions table
cursor.execute("""
    SELECT COUNT(*) as count FROM tenant.flow_executions
    WHERE created_at > NOW() - INTERVAL '10 minutes'
""")
flow_count = cursor.fetchone()['count']
print(f"\nflow_executions table: {flow_count} records (last 10 min)")

# Check step_executions table
cursor.execute("""
    SELECT COUNT(*) as count FROM tenant.step_executions
    WHERE created_at > NOW() - INTERVAL '10 minutes'
""")
step_count = cursor.fetchone()['count']
print(f"step_executions table: {step_count} records (last 10 min)")

# Also check test persistence schema
cursor.execute("""
    SELECT COUNT(*) as count FROM persistence.workflow_entities
""")
test_count = cursor.fetchone()['count'] if cursor.fetchone() else 0
print(f"\nTest persistence.workflow_entities: {test_count} records")

print("\n" + "="*70)

if work_items_count > 0 or documents_count > 0 or fields_count > 0:
    print("✅ DATA PERSISTED TO PRODUCTION TABLES!")
else:
    print("❌ NO DATA IN PRODUCTION TABLES")
    print("\nChecking if TypeScript worker is receiving signals...")
    
print("="*70)

cursor.close()
conn.close()