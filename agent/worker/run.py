import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor

import aiohttp
from temporalio.client import Client
from temporalio.worker import Worker
from temporalio.contrib.pydantic import pydantic_data_converter

from agent.worker.activities import DSLActivities
from agent.worker.workflows import DSLWorkflow
from agent.config import (
    TEMPORAL_CLUSTER_URL,
    TEMPORAL_CLUSTER_NAMESPACE,
    TEMPORAL_CLUSTER_API_KEY,
    TEMPORAL_CLUSTER_TASK_QUEUE,
    TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES,
)

logger = logging.getLogger("agent_worker")

interrupt_event = asyncio.Event()


async def main() -> None:
    client = await Client.connect(
        target_host=TEMPORAL_CLUSTER_URL,
        namespace=TEMPORAL_CLUSTER_NAMESPACE,
        api_key=TEMPORAL_CLUSTER_API_KEY,
        data_converter=pydantic_data_converter,
    )
    max_concurrent_activities = TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES
    with ThreadPoolExecutor(max_workers=max_concurrent_activities) as executor:
        async with aiohttp.ClientSession() as session:
            dsl_activities = DSLActivities(session=session)
            activities = [
                dsl_activities.task,
                dsl_activities.runtime_expression,
            ]
            async with Worker(
                client,
                task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
                workflows=[DSLWorkflow],
                activities=activities,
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
