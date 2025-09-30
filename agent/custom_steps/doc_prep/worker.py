import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor

from temporalio.worker import Worker

from core.base_worker import create_persistence_enabled_worker
from worker.client import get_temporal_client
from .file_preparations import split_file
from .ocr_preparations import split_pages, run_ocr
from .workflows import UnpackWorkflow, OCRWorkflow
from config import (
    TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES,
)

logger = logging.getLogger("agent_worker")

interrupt_event = asyncio.Event()


async def main() -> None:
    client = await get_temporal_client()
    max_concurrent_activities = TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES
    with ThreadPoolExecutor(max_workers=max_concurrent_activities) as executor:
        async with create_persistence_enabled_worker(
            client,
            task_queue=UnpackWorkflow.task_queue,
            workflows=[UnpackWorkflow, OCRWorkflow],
            activities=[split_file, split_pages, run_ocr],
            activity_executor=executor,
            max_concurrent_activities=max_concurrent_activities,
            persistence_workflow_id="persistence-workflow",
            persistence_workflow_class="PersistenceCollectorWorkflow",
            persistence_workflow_task_queue="persistence-queue",
            enable_entity_detection=True,
            enable_lifecycle_tracking=True,
        ):
            # Wait until interrupted
            logger.warning("Doc Prep Worker started, ctrl+c to exit")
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
        loop.run_until_complete(loop.shutdown_asyncgens())
