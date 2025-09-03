import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor

from temporalio.worker import Worker

from worker.client import get_temporal_client
from .activities import run_ocr
from .workflows import DocProcWorkflow
from config import (
    TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES,
)

logger = logging.getLogger("agent_worker")

interrupt_event = asyncio.Event()


async def main() -> None:
    client = await get_temporal_client()
    max_concurrent_activities = TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES
    with ThreadPoolExecutor(max_workers=max_concurrent_activities) as executor:
        async with Worker(
            client,
            task_queue=DocProcWorkflow.task_queue,
            workflows=[DocProcWorkflow],
            activities=[run_ocr],
            activity_executor=executor,
            max_concurrent_activities=max_concurrent_activities,
        ):
            # Wait until interrupted
            logger.warning("Worker started, ctrl+c to exit")
            await interrupt_event.wait()
            logger.warning("Shutting down")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    loop = asyncio.new_event_loop()
    try:
        loop.run_until_complete(main())
    except KeyboardInterrupt:
        interrupt_event.set()
        loop.run_until_complete(loop.shutdown_asyncgens())
