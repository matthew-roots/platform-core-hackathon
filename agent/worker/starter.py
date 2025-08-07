import asyncio
import json
import logging
import yaml
from pathlib import Path
from uuid import uuid4

from temporalio.client import Client
from temporalio.contrib.pydantic import pydantic_data_converter

from agent.dsl.models import Workflow
from agent.dsl.classes import DSLInput
from agent.utils.schema_validation import validate_workflow
from agent.worker.workflows import DSLWorkflow
from agent.config import (
    TEMPORAL_CLUSTER_URL,
    TEMPORAL_CLUSTER_NAMESPACE,
    TEMPORAL_CLUSTER_API_KEY,
    TEMPORAL_CLUSTER_TASK_QUEUE,
)

logger = logging.getLogger("agent_starter")


async def main() -> None:
    schema_path = Path("shared/schemas/serverlessworkflow/v1.0.0/schema.json")
    schema = json.loads(schema_path.read_text())
    yaml_content = Path("agent/tests/data/workflow3.yaml").read_text()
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
        },
    )

    client = await Client.connect(
        target_host=TEMPORAL_CLUSTER_URL,
        namespace=TEMPORAL_CLUSTER_NAMESPACE,
        api_key=TEMPORAL_CLUSTER_API_KEY,
        data_converter=pydantic_data_converter,
    )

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
