"""
Example usage of the persistence interceptor setup.

This example shows how to integrate the persistence interceptors with 
a Temporal worker to automatically detect and persist entities.
"""

import asyncio
import logging
from datetime import timedelta

from temporalio import workflow, activity
from temporalio.client import Client
from temporalio.worker import Worker

# Import the persistence setup
from . import setup_persistence


# Example workflow that produces entities
@workflow.defn
class ExampleWorkflow:
    @workflow.run
    async def run(self, input_data: dict) -> dict:
        # Execute an activity that might produce entities
        result = await workflow.execute_activity(
            example_activity,
            input_data,
            start_to_close_timeout=timedelta(seconds=30),
        )
        
        # Return result that might contain entities
        return {
            "status": "completed",
            "items": [
                {"id": "item1", "name": "Document 1", "type": "document"},
                {"id": "item2", "name": "Document 2", "type": "document"},
            ],
            "documents": [
                {
                    "id": "doc1", 
                    "title": "Report 1",
                    "fields": [
                        {"name": "title", "value": "Annual Report"},
                        {"name": "year", "value": "2024"},
                    ]
                }
            ],
            "metadata": result
        }


# Example activity that produces entities
@activity.defn
async def example_activity(input_data: dict) -> dict:
    # Simulate some processing
    await asyncio.sleep(1)
    
    # Return data with entities
    return {
        "processed": True,
        "fields": [
            {"key": "processor", "value": "example-processor"},
            {"key": "timestamp", "value": "2024-01-01T00:00:00Z"},
        ],
        "documents": [
            {
                "id": "processed_doc",
                "content": "Processed content",
                "fields": [
                    {"name": "status", "value": "processed"},
                ]
            }
        ]
    }


async def main():
    """
    Example of setting up a worker with persistence interceptors.
    """
    # Configure logging
    logging.basicConfig(level=logging.INFO)
    logger = logging.getLogger(__name__)
    
    # Connect to Temporal
    client = await Client.connect("localhost:7233")
    
    # Setup persistence interceptor
    persistence_interceptor = setup_persistence(
        client=client,
        logger=logger
    )
    
    # Create worker with persistence interceptor
    worker = Worker(
        client,
        task_queue="example-task-queue",
        workflows=[ExampleWorkflow],
        activities=[example_activity],
        interceptors=[persistence_interceptor]  # Add persistence interceptor
    )
    
    logger.info("Starting worker with persistence interceptor...")
    
    # Start the worker
    await worker.run()


async def run_example_workflow():
    """
    Example of running a workflow that will trigger persistence.
    """
    # Connect to Temporal
    client = await Client.connect("localhost:7233")
    
    # Start the workflow
    handle = await client.start_workflow(
        ExampleWorkflow.run,
        {"tenant_id": "example-tenant", "user_id": "example-user"},
        id="example-workflow-1",
        task_queue="example-task-queue",
    )
    
    # Wait for result
    result = await handle.result()
    print(f"Workflow result: {result}")
    
    await client.close()


if __name__ == "__main__":
    # Run the worker
    # asyncio.run(main())
    
    # Or run an example workflow
    asyncio.run(run_example_workflow())