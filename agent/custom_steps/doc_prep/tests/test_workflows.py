import uuid

import pytest
from temporalio.worker import Worker
from temporalio.testing import WorkflowEnvironment

from custom_steps.doc_prep.activities import run_ocr
from custom_steps.doc_prep.workflows import DocPrepWorkflow


@pytest.mark.asyncio
async def test_workflow1():
    task_queue_name = str(uuid.uuid4())
    async with await WorkflowEnvironment.start_time_skipping() as env:
        async with Worker(
            env.client,
            task_queue=task_queue_name,
            workflows=[DocPrepWorkflow],
            activities=[run_ocr],
        ):
            # TODO: add unit tests
            pass
