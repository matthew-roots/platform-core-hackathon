from typing import Any
from uuid import uuid4


def starter(arg1: Any) -> str:
    # placeholder for starter function to kickoff a docproc workflow
    """
    client = await get_temporal_client()
    workflow_id = str(uuid4())
    results = await client.start_workflow(
        workflow=DocProcWorkflow,
        arg=arg1,
        id=workflow_id,
        task_queue=task_queue,
    )
    return results
    """

    return str(uuid4())
