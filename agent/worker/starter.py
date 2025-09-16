import argparse
import asyncio
import json
import logging
import yaml
from pathlib import Path
from uuid import uuid4

from dsl.models import Workflow
from dsl.classes import DSLInput
from utils.schema_validation import validate_workflow
from worker.client import get_temporal_client
from worker.workflows import DSLWorkflow
from config import TEMPORAL_CLUSTER_TASK_QUEUE

logger = logging.getLogger("agent_starter")


async def main(args) -> None:
    if not args.workflow_path.exists():
        logger.error(f"Workflow file not found: {args.workflow_path}")
        return

    schema_path = Path("../shared/schemas/serverlessworkflow/v1.0.0/schema.json")
    schema = json.loads(schema_path.read_text())

    yaml_content = args.workflow_path.read_text()
    workflow_json = yaml.safe_load(yaml_content)

    await validate_workflow(workflow_json, schema=schema)

    variables = json.loads(args.variables) if args.variables else {}

    dsl_input = DSLInput(
        workflow=Workflow.model_validate(workflow_json),
        variables=variables,
    )

    client = await get_temporal_client()
    workflow_id = str(uuid4())

    logger.info(f"Starting workflow: {workflow_id}")
    handle = await client.start_workflow(
        workflow=DSLWorkflow.run,
        arg=dsl_input,
        id=workflow_id,
        task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
    )
    logger.info(f"Started: {handle.id}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Start a workflow")
    parser.add_argument(
        "workflow_path", type=Path, help="Path to the workflow YAML file"
    )
    parser.add_argument(
        "--variables", type=str, help="JSON string of variables for the workflow"
    )
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO)
    asyncio.run(main(args))
