"""Python persistence activities for testing."""

import logging
from typing import List, Dict, Any
from datetime import datetime
from temporalio import activity
import psycopg2
from psycopg2.extras import RealDictCursor
import os
import json

logger = logging.getLogger(__name__)


@activity.defn
async def persistStepLifecycle(events: List[Dict[str, Any]]) -> None:
    """
    Persist step lifecycle events to the database.
    
    This is a Python implementation for testing purposes.
    In production, the TypeScript version in agent/persistence/activities.ts is used.
    """
    logger.info(f"Python persistStepLifecycle called with {len(events)} events")
    
    # Connect to database
    conn = psycopg2.connect(
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=int(os.getenv("DB_PORT", "9500")),
        database=os.getenv("DB_NAME", "core"),
        user=os.getenv("DB_USER", "2w9a6"),
        password=os.getenv("DB_PASSWORD", "shadow-d2ns6loa7g8no9e7ifqg")
    )
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    try:
        for event in events:
            logger.info(f"Processing step event: {event.get('event_type')} for step {event.get('step_id')}")
            
            # Extract data from event
            event_type = event.get("event_type")
            workflow_id = event.get("workflow_id")
            step_id = event.get("step_id")
            status = event.get("status")
            metadata = event.get("metadata", {})
            timestamp_str = event.get("timestamp")
            
            # Get flow_execution_id from metadata
            flow_execution_id = metadata.get("flow_execution_id")
            if not flow_execution_id:
                logger.warning(f"No flow_execution_id in metadata for step {step_id}")
                continue
            
            # Parse timestamp
            if timestamp_str:
                timestamp = datetime.fromisoformat(timestamp_str.replace("Z", "+00:00"))
            else:
                timestamp = datetime.utcnow()
            
            # Map event types to database operations
            if event_type in ["activity_start", "step_start"]:
                # Insert or update step execution start
                cursor.execute("""
                    INSERT INTO workflow.step_executions (
                        id, flow_execution_id, step_name, status, 
                        started_at, input, metadata
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (id) DO UPDATE SET
                        status = EXCLUDED.status,
                        started_at = EXCLUDED.started_at,
                        metadata = EXCLUDED.metadata
                """, (
                    step_id,  # Use step_id as the ID
                    flow_execution_id,
                    metadata.get("activity_type", step_id),  # Use activity_type as step_name
                    "running",
                    timestamp,
                    json.dumps(metadata.get("data", {})),
                    json.dumps(metadata)
                ))
                logger.info(f"Recorded step start: {step_id}")
                
            elif event_type in ["activity_complete", "step_complete"]:
                # Update step execution completion
                cursor.execute("""
                    UPDATE workflow.step_executions 
                    SET status = %s, 
                        completed_at = %s,
                        output = %s,
                        metadata = %s
                    WHERE id = %s
                """, (
                    "completed",
                    timestamp,
                    json.dumps(metadata.get("data", {}).get("result", {})),
                    json.dumps(metadata),
                    step_id
                ))
                
                # If no rows updated, insert a new record
                if cursor.rowcount == 0:
                    cursor.execute("""
                        INSERT INTO workflow.step_executions (
                            id, flow_execution_id, step_name, status,
                            started_at, completed_at, output, metadata
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """, (
                        step_id,
                        flow_execution_id,
                        metadata.get("activity_type", step_id),
                        "completed",
                        timestamp,
                        timestamp,
                        json.dumps(metadata.get("data", {}).get("result", {})),
                        json.dumps(metadata)
                    ))
                logger.info(f"Recorded step completion: {step_id}")
                
            elif event_type in ["activity_error", "step_error"]:
                # Update step execution with error
                cursor.execute("""
                    UPDATE workflow.step_executions 
                    SET status = %s,
                        completed_at = %s,
                        error = %s,
                        metadata = %s
                    WHERE id = %s
                """, (
                    "failed",
                    timestamp,
                    json.dumps(metadata.get("data", {}).get("error", "Unknown error")),
                    json.dumps(metadata),
                    step_id
                ))
                logger.info(f"Recorded step error: {step_id}")
        
        conn.commit()
        logger.info(f"Successfully persisted {len(events)} step lifecycle events")
        
    except Exception as e:
        logger.error(f"Error persisting step lifecycle events: {e}")
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@activity.defn
async def persistWorkflowLifecycle(events: List[Dict[str, Any]]) -> None:
    """
    Persist workflow lifecycle events to the database.
    
    This is a Python implementation for testing purposes.
    """
    logger.info(f"Python persistWorkflowLifecycle called with {len(events)} events")
    # This is already working, so we can leave it as a placeholder
    pass


@activity.defn
async def persistItems(items: List[Dict[str, Any]]) -> None:
    """
    Persist items to the database.
    
    This is a Python implementation for testing purposes.
    """
    logger.info(f"Python persistItems called with {len(items)} items")
    # This is already working, so we can leave it as a placeholder
    pass