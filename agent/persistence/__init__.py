"""
Persistence activities for Temporal workflows.

This module provides TypeScript-based persistence activities that can be
called from Python workflows through Temporal's task queue mechanism.

The persistence activities handle:
- Flow and step execution tracking
- Entity persistence (items, documents, fields)
- Artifact management
- Checkpoint management
- Batch processing operations

Usage:
    from persistence.activities import persistenceActivities
    
    # In a workflow
    await workflow.execute_activity(
        "recordFlowExecutionStart",
        data,
        task_queue="persistence-activities"
    )
"""

__version__ = "1.0.0"