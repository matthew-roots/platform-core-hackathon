from unittest.mock import MagicMock

import pytest
from temporalio.testing import ActivityEnvironment

from agent.worker.activities import DSLActivities
from agent.dsl.classes import State


@pytest.mark.asyncio
async def test_runtime_expression_activity():
    env = ActivityEnvironment()
    mock_session = MagicMock()
    acts = DSLActivities(mock_session)
    expression = "${ . }"
    state = State(variables={"name": "Alice", "$secrets": {"API_KEY": "API_KEY"}})
    result = await env.run(
        acts.runtime_expression,
        "/",
        expression,
        state,
    )
    assert result == {"name": "Alice"}
