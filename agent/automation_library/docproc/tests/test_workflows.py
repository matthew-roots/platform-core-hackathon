import uuid

import pytest
from temporalio.worker import Worker
from temporalio.testing import WorkflowEnvironment

from automation_library.docproc.activities import run_ocr
from automation_library.docproc.workflows import DocProcWorkflow


@pytest.mark.asyncio
async def test_workflow1():
    task_queue_name = str(uuid.uuid4())
    async with await WorkflowEnvironment.start_time_skipping() as env:
        async with Worker(
            env.client,
            task_queue=task_queue_name,
            workflows=[DocProcWorkflow],
            activities=[run_ocr],
        ):
            assert {"words": [], "lines": []} == await env.client.execute_workflow(
                DocProcWorkflow.run,
                {"file": "test.pdf"},
                id=str(uuid.uuid4()),
                task_queue=task_queue_name,
            )
