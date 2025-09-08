from unittest.mock import MagicMock

import pytest
from temporalio.testing import ActivityEnvironment

from agent.worker.activities import DSLActivities
from agent.dsl.classes import State
from dsl.models import SetTask, Export, Output


@pytest.mark.asyncio
async def test_runtime_expression_activity():
    env = ActivityEnvironment()
    mock_session = MagicMock()
    mock_client = MagicMock()
    acts = DSLActivities(mock_client, mock_session)
    expression = "${ . }"
    state = State(variables={"name": "Alice", "$secrets": {"API_KEY": "API_KEY"}})
    result = await env.run(
        acts.runtime_expression,
        "/",
        expression,
        state,
    )
    assert result == {"name": "Alice"}


@pytest.mark.parametrize(
    "variables, task, expected_output",
    [
        (
            # 0 - set from input
            {"name": "Alice"},
            SetTask(set={"user": "${ .name }"}),
            {
                "$context": {},
                "$input": {"name": "Alice"},
                "$output": {"user": "Alice"},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 1 - set with no input
            {},
            SetTask(set={"numbers": [1, 2, 3, 4]}),
            {
                "$context": {},
                "$input": {},
                "$output": {"numbers": [1, 2, 3, 4]},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 2 - set with no input, export same output
            {},
            SetTask(
                set={"numbers": [1, 2, 3, 4]},
                export=Export(as_={"exported_numbers": "${ $output.numbers}"}),
            ),
            {
                "$context": {"exported_numbers": [1, 2, 3, 4]},
                "$input": {},
                "$output": {"numbers": [1, 2, 3, 4]},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 3 - set with no input, export same output
            {},
            SetTask(
                set={"numbers": [1, 2, 3, 4]},
                export=Export(as_={"exported_numbers": "${ .numbers}"}),
            ),
            {
                "$context": {"exported_numbers": [1, 2, 3, 4]},
                "$input": {},
                "$output": {"numbers": [1, 2, 3, 4]},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 4 - set with no input, explicit output, export same output
            {},
            SetTask(
                set={"numbers": [1, 2, 3, 4]},
                output=Output(as_={"transformed_numbers": "${ .numbers }"}),
                export=Export(
                    as_={"exported_numbers": "${ $output.transformed_numbers }"}
                ),
            ),
            {
                "$context": {"exported_numbers": [1, 2, 3, 4]},
                "$input": {},
                "$output": {"transformed_numbers": [1, 2, 3, 4]},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 5 - set with no input, explicit output, export same output
            {},
            SetTask(
                set={"numbers": [1, 2, 3, 4]},
                output=Output(as_={"transformed_numbers": "${ .numbers }"}),
                export=Export(as_={"exported_numbers": "${ .transformed_numbers }"}),
            ),
            {
                "$context": {"exported_numbers": [1, 2, 3, 4]},
                "$input": {},
                "$output": {"transformed_numbers": [1, 2, 3, 4]},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 6 - set with no input, explicit output, export same output
            {},
            SetTask(
                set={"numbers": [1, 2, 3, 4]},
                output=Output(as_={"transformed_numbers": "${ .numbers }"}),
                export=Export(
                    as_={"exported_numbers": "${ $output.transformed_numbers }"}
                ),
            ),
            {
                "$context": {"exported_numbers": [1, 2, 3, 4]},
                "$input": {},
                "$output": {"transformed_numbers": [1, 2, 3, 4]},
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 7 - set with no input, explicit output (expr), export same output
            {},
            SetTask(
                set={"numbers": [1, 2, 3, 4]},
                output=Output(as_="${ . + {transformed_numbers: .numbers } }"),
                export=Export(
                    as_={"exported_numbers": "${ $output.transformed_numbers }"}
                ),
            ),
            {
                "$context": {"exported_numbers": [1, 2, 3, 4]},
                "$input": {},
                "$output": {
                    "numbers": [1, 2, 3, 4],
                    "transformed_numbers": [1, 2, 3, 4],
                },
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
        (
            # 8 - set with no input, explicit output (expr), export same output
            {},
            SetTask(
                set={"numbers": [1, 2, 3, 4]},
                output=Output(as_="${ . + {transformed_numbers: .numbers } }"),
                export=Export(as_={"exported_numbers": "${ $output.numbers }"}),
            ),
            {
                "$context": {"exported_numbers": [1, 2, 3, 4]},
                "$input": {},
                "$output": {
                    "numbers": [1, 2, 3, 4],
                    "transformed_numbers": [1, 2, 3, 4],
                },
                "$secrets": {},
                "$task": {},
                "$workflow": {},
                "$runtime": {},
                "$authorization": {},
            },
        ),
    ],
)
@pytest.mark.asyncio
async def test_set_task_activity(variables, task, expected_output):
    ref = "/do/0/set"
    env = ActivityEnvironment()
    mock_session = MagicMock()
    mock_client = MagicMock()
    acts = DSLActivities(mock_client, mock_session)
    state = State(variables)
    result = await env.run(
        acts.task,
        ref,
        task,
        state,
    )
    assert result.variables == expected_output
