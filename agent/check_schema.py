#!/usr/bin/env python3
"""Check the actual schema of production tables."""

import psycopg2

conn = psycopg2.connect(
    host="127.0.0.1",
    port=9500,
    database="core",
    user="2w9a6",
    password="local"
)
cursor = conn.cursor()

# Get column names for workflows.fields table
cursor.execute("""
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_schema = 'workflows' 
    AND table_name = 'fields'
    ORDER BY ordinal_position
""")

print("\nColumns in workflows.fields table:")
print("-" * 40)
for col in cursor.fetchall():
    print(f"  {col[0]}: {col[1]}")

# Get column names for workflows.documents table
cursor.execute("""
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_schema = 'workflows' 
    AND table_name = 'documents'
    ORDER BY ordinal_position
""")

print("\nColumns in workflows.documents table:")
print("-" * 40)
for col in cursor.fetchall():
    print(f"  {col[0]}: {col[1]}")

# Get column names for workflows.work_items table
cursor.execute("""
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_schema = 'workflows' 
    AND table_name = 'work_items'
    ORDER BY ordinal_position
""")

print("\nColumns in workflows.work_items table:")
print("-" * 40)
for col in cursor.fetchall():
    print(f"  {col[0]}: {col[1]}")

cursor.close()
conn.close()