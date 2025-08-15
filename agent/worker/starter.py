import asyncio
import json
import logging
import yaml
from pathlib import Path
from uuid import uuid4

from agent.dsl.models import Workflow
from agent.dsl.classes import DSLInput
from agent.utils.schema_validation import validate_workflow
from agent.worker.client import get_temporal_client
from agent.worker.workflows import DSLWorkflow
from agent.config import TEMPORAL_CLUSTER_TASK_QUEUE

logger = logging.getLogger("agent_starter")


async def main() -> None:
    schema_path = Path("shared/schemas/serverlessworkflow/v1.0.0/schema.json")
    schema = json.loads(schema_path.read_text())
    yaml_content = Path("agent/tests/data/workflow5.yaml").read_text()
    workflow_json = yaml.safe_load(yaml_content)
    await validate_workflow(workflow_json, schema=schema)

    # Prepare input for the workflow
    dsl_input = DSLInput(
        workflow=Workflow.model_validate(workflow_json),
        variables={
            "example_variable": "value",
            "another_variable": 42,
            "pets": ["dog", "cat", "fish"],
            "orderType": "physical",
            "msgraph_tenant_id": "0e39e77c-3baf-4f4d-a6c5-312fcc53d5bd",
            "msgraph_client_id": "782edac9-3abc-4084-810b-44b6a8373b3b",
            "msgraph_user": "adf94d60-b8d3-4ce2-8852-f37fc0423c2c",
            "msgraph_inbox": "AAMkADBkYTRiZDMzLTY2YjEtNGRkZC04NjYyLTA0ZDQxZjIyMjY5NwAuAAAAAAASlVPPJn5aSaXpRxfuSq_2AQDTMf15KSHVTb0B1FCaCfuZAAAAAAEMAAA=",
            "$secrets": {"msgraph_client_secret": "MSGRAPH_CLIENT_SECRET"},
        },
    )

    client = await get_temporal_client()

    # Execute a workflow
    logger.info("executing workflow...")
    workflow_id = str(uuid4())
    handle = await client.start_workflow(
        workflow=DSLWorkflow.run,
        arg=dsl_input,
        id=workflow_id,
        task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
    )
    logger.info(f"Workflow started: {handle.id}")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())
