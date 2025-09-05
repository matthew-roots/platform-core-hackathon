import uuid
from pathlib import Path
from unittest.mock import patch

import aiohttp
import pytest
import yaml
from temporalio.worker import Worker, UnsandboxedWorkflowRunner
from temporalio.testing import WorkflowEnvironment


from agent.worker.activities import DSLActivities
from agent.worker.workflows import DSLWorkflow
from agent.dsl.classes import DSLInput
from agent.dsl.models import Workflow
from utils.schema_validation import validate_workflow

# from agent.mocks.secrets import MockSecretService


class FakeMockSecretService:
    """A fake mock secret service for testing purposes."""

    secrets: dict = {}

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_value, traceback):
        pass

    async def get_secret(self, namespace: str, key: str) -> str:
        try:
            return self.secrets[namespace][key]
        except KeyError:
            return


@pytest.mark.parametrize(
    "workflow_path, initial_state, secrets, final_state, ref_history",
    [
        (
            Path("tests/data/workflow6.yaml"),
            {},
            {},
            {
                "$authorization": {},
                "$context": {"finalMessage": "afterSubFlow logic: True"},
                "$input": {},
                "$output": {"message": "afterSubFlow logic: True"},
                "$runtime": {},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/beforeSubFlow",
                "/do/1/setNumbers",
                "/do/2/trySubFlow",
                "/do/2/trySubFlow/try/0/workflow9",
                "/do/2/trySubFlow/try/0/workflow9/do/0/setNumber",
                "/do/2/trySubFlow/try/0/workflow9/do/1/isNumberOdd",
                "/do/2/trySubFlow/try/1/afterSubFlow",
            ],
        ),
        (
            Path("tests/data/workflow8.yaml"),
            {},
            {},
            {
                "$authorization": {},
                "$context": {},
                "$input": {},
                "$output": {},
                "$runtime": {},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/setNumbers",
                "/do/1/checkNumbers",
                "/do/1/checkNumbers/for/0",
                "/do/1/checkNumbers/for/0/do/0/oddEven",
                "/do/1/checkNumbers/for/1",
                "/do/1/checkNumbers/for/1/do/0/oddEven",
                "/do/1/checkNumbers/for/2",
                "/do/1/checkNumbers/for/2/do/0/oddEven",
                "/do/1/checkNumbers/for/3",
                "/do/1/checkNumbers/for/3/do/0/oddEven",
            ],
        ),
        (
            Path("tests/data/workflow9.yaml"),
            {"numbers": [5, 2, 4, 8]},
            {},
            {
                "$authorization": {},
                "$context": {},
                "$input": {},
                "$output": {"isOdd": True},
                "$runtime": {},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/setNumber",
                "/do/1/isNumberOdd",
            ],
        ),
        (
            Path("tests/data/workflow10.yaml"),
            {"numbers": [5, 2, 4, 8]},
            {},
            {
                "$authorization": {},
                "$context": {"ex": 1000},
                "$input": {},
                "$output": {"result": True, "x": 1000},
                "$runtime": {},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/isNumberOdd",
            ],
        ),
        (
            Path("tests/data/workflow11.yaml"),
            {},
            {},
            {
                "$authorization": {},
                "$context": {},
                "$input": {},
                "$output": {"greetings": "Hello, John Doe!"},
                "$runtime": {},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/setUser",
                "/do/1/callCustomGreet",
            ],
        ),
        (
            Path("tests/data/workflow12.yaml"),
            {},
            {},
            {
                "$authorization": {},
                "$context": {},
                "$input": {},
                "$output": {"url": "https://postman-echo.com/post"},
                "$runtime": {},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/callPostmanEcho",
            ],
        ),
        (
            Path("tests/data/workflow14.yaml"),
            {"$secrets": {"MY_INJECTED_SECRET": None}},
            {
                "default": {
                    "MY_SECRET": "secret",
                }
            },
            {
                "$authorization": {},
                "$context": {},
                "$input": {},
                "$output": {"isValid": True},
                "$runtime": {},
                "$secrets": {"MY_SECRET": None},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/setSecretHash",
                "/do/1/validateSecret",
            ],
        ),
        (
            Path("tests/data/workflow14.yaml"),
            {"$secrets": {"MY_INJECTED_SECRET": None}},
            {
                "default": {
                    "MY_SECRET": "wrong secret",
                }
            },
            {
                "$authorization": {},
                "$context": {},
                "$input": {},
                "$output": {"isValid": False},
                "$runtime": {},
                "$secrets": {"MY_SECRET": None},
                "$task": {},
                "$workflow": {},
            },
            [
                "/do/0/setSecretHash",
                "/do/1/validateSecret",
            ],
        ),
    ],
)
@pytest.mark.asyncio
async def test_dsl_workflow(
    swf_schema: dict,
    workflow_path: Path,
    initial_state: dict,
    secrets: dict,
    final_state: dict,
    ref_history: list[str],
):
    task_queue_name = str(uuid.uuid4())

    yaml_content = workflow_path.read_text()
    workflow_json = yaml.safe_load(yaml_content)
    await validate_workflow(workflow_json, schema=swf_schema)

    workflow = Workflow.model_validate(workflow_json)
    dsl_input = DSLInput(
        workflow=workflow,
        variables=initial_state,
    )

    with patch(
        "agent.worker.activities.MockSecretService",
        FakeMockSecretService,
    ):
        # change the secrets to be used in the fake service
        FakeMockSecretService.secrets = secrets
        async with aiohttp.ClientSession() as session:
            async with await WorkflowEnvironment.start_time_skipping() as env:
                client = env.client
                dsl_activities = DSLActivities(client=client, session=session)
                async with Worker(
                    client,
                    task_queue=task_queue_name,
                    workflows=[DSLWorkflow],
                    activities=[
                        dsl_activities.task,
                        dsl_activities.runtime_expression,
                        dsl_activities.get_child_workflow,
                        dsl_activities.query_child_workflow,
                    ],
                    workflow_runner=UnsandboxedWorkflowRunner(),
                    debug_mode=True,
                ):
                    handle = await client.start_workflow(
                        workflow=DSLWorkflow.run,
                        arg=dsl_input,
                        id="test" + str(uuid.uuid4()),
                        task_queue=task_queue_name,
                    )

                    # verify the resulting state
                    results = await handle.result()
                    assert results == final_state

                    # verify the path taken
                    path_taken = await handle.query(DSLWorkflow.get_ref_history)
                    assert path_taken == ref_history
