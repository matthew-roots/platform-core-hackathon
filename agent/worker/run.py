import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor

import aiohttp
from temporalio.worker import Worker

from core.base_worker import create_persistence_enabled_worker
from worker.client import get_temporal_client
from worker.activities import DSLActivities, EncoreActivities
from worker.workflows import DSLWorkflow, TriggerWorkflow, EncoreRunWorkflow
from config import (
    TEMPORAL_CLUSTER_TASK_QUEUE,
    TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES,
)

logger = logging.getLogger("agent_worker")

interrupt_event = asyncio.Event()


# TODO: separate out activities and workflows for roots namespace and customer namespace workers
async def main() -> None:
    client = await get_temporal_client()
    max_concurrent_activities = TEMPORAL_MAX_CONCURRENT_WORKER_ACTIVITIES
    with ThreadPoolExecutor(max_workers=max_concurrent_activities) as executor:
        async with aiohttp.ClientSession() as session:
            dsl_activities = DSLActivities(client=client, session=session)
            encore_activities = EncoreActivities(session=session)
            activities = [
                dsl_activities.task,
                dsl_activities.runtime_expression,
                dsl_activities.get_child_workflow,
                dsl_activities.query_child_workflow,
                encore_activities.secrets_list_variables,
                encore_activities.secrets_resolve_variables,
                encore_activities.uuidgen_next,
                encore_activities.get_flow,
                encore_activities.get_configuration,
                encore_activities.list_trigger_rules,
                encore_activities.update_item,
                encore_activities.get_item,
            ]
            async with create_persistence_enabled_worker(
                client,
                task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
                workflows=[DSLWorkflow, TriggerWorkflow, EncoreRunWorkflow],
                activities=activities,
                activity_executor=executor,
                max_concurrent_activities=max_concurrent_activities,
                persistence_workflow_id="persistence-workflow",
                persistence_workflow_class="PersistenceCollectorWorkflow",
                persistence_workflow_task_queue="persistence-queue",
                enable_entity_detection=True,
                enable_lifecycle_tracking=True,
            ):
                # Wait until interrupted
                logger.warning("Worker started, ctrl+c to exit")
                await interrupt_event.wait()
                logger.warning("Shutting down")


if __name__ == "__main__":
    # TODO: Standardize Logging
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
