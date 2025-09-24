import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor

from temporalio.worker import Worker
from temporalio.client import Client
from temporalio.exceptions import WorkflowAlreadyStartedError

from .workflows.persistence_workflow import PersistenceWorkflow
from config import (
    TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES,
)

logger = logging.getLogger("persistence_worker")

interrupt_event = asyncio.Event()


async def start_persistence_workflow(client: Client, workflow_id: str = "persistence-workflow"):
    """Start the persistence workflow if not already running."""
    try:
        handle = await client.start_workflow(
            PersistenceWorkflow.run,
            id=workflow_id,
            task_queue="persistence-queue"
        )
        logger.info(f"Started PersistenceWorkflow: {workflow_id}")
        return handle
    except WorkflowAlreadyStartedError:
        logger.info(f"PersistenceWorkflow already running: {workflow_id}")
        return client.get_workflow_handle(workflow_id)


async def main() -> None:
    """Run the persistence worker."""
    # Parse command line arguments
    import argparse
    parser = argparse.ArgumentParser(description="Persistence Worker")
    parser.add_argument("--queue", default="persistence-queue",
                       choices=["persistence-queue", "persistence-activities"],
                       help="Task queue to listen on")
    parser.add_argument("--start-workflow", action="store_true",
                       help="Start the persistence workflow before running worker")
    args = parser.parse_args()
    
    # Connect to Temporal
    client = await Client.connect("localhost:7233")
    
    # Start workflow if requested
    if args.start_workflow:
        await start_persistence_workflow(client)
    
    max_concurrent_activities = TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES
    
    # Configure worker based on task queue
    if args.queue == "persistence-queue":
        # Main persistence queue - runs ONLY the workflow
        # The workflow will call activities on persistence-activities queue (handled by TypeScript)
        worker = Worker(
            client,
            task_queue="persistence-queue",
            workflows=[PersistenceWorkflow],
            max_concurrent_activities=max_concurrent_activities,
        )
    else:
        # This shouldn't be used - TypeScript worker handles persistence-activities queue
        raise ValueError(
            "Python worker should not run on persistence-activities queue. "
            "The TypeScript worker handles actual database operations."
        )
    
    async with worker:
        logger.warning(f"Persistence Worker started on {args.queue}, ctrl+c to exit")
        await interrupt_event.wait()
        logger.warning("Shutting down")


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="[%(asctime)s %(levelname).4s] [%(pathname)s:%(lineno)d] | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    loop = asyncio.new_event_loop()
    try:
        loop.run_until_complete(main())
    except KeyboardInterrupt:
        interrupt_event.set()
        loop.run_until_complete(asyncio.sleep(0.5))
    finally:
        loop.close()