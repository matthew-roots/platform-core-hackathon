"""
DSL Validation Integration Tests
===============================

Tests for DSL validation and error handling.
"""

import pytest
import asyncio
from uuid import uuid4
from temporalio.worker import Worker

from dsl.models import Workflow
from dsl.classes import DSLInput
from worker.workflows import DSLWorkflow


@pytest.mark.asyncio
class TestDSLValidation:
    """Tests for DSL validation and error handling."""

    async def test_invalid_dsl_input_validation(self, workflow_env, dsl_activities):
        """Test that invalid DSL inputs are properly validated and rejected."""

        # Test 1: Missing required document fields should fail at pydantic validation
        invalid_workflow_1 = {"do": [{"test": {"set": {"value": "test"}}}]}

        with pytest.raises(ValueError):
            Workflow.model_validate(invalid_workflow_1)

        # Test 2: Valid workflow structure but invalid HTTP endpoint should fail during execution
        client = workflow_env.client
        task_queue_name = f"test-invalid-dsl-{uuid4()}"

        # Create a workflow with an invalid endpoint that will fail at runtime
        invalid_workflow_2 = {
            "document": {
                "dsl": "1.0.0",
                "namespace": "default",
                "name": "test",
                "version": "1.0.0",
            },
            "do": [
                {
                    "testInvalidEndpoint": {
                        "call": "http",
                        "with": {
                            "method": "get",
                            "endpoint": "https://invalid-nonexistent-domain-12345.com/api",
                        },
                    }
                }
            ],
        }

        async with Worker(
            client,
            task_queue=task_queue_name,
            workflows=[DSLWorkflow],
            activities=[dsl_activities.task, dsl_activities.runtime_expression],
        ):
            workflow = Workflow.model_validate(invalid_workflow_2)
            dsl_input = DSLInput(workflow=workflow, variables={})

            # This should fail during execution due to invalid endpoint
            with pytest.raises(Exception):
                await asyncio.wait_for(
                    client.execute_workflow(
                        DSLWorkflow.run,
                        dsl_input,
                        id=f"test-invalid-{uuid4()}",
                        task_queue=task_queue_name,
                    ),
                    timeout=10.0,
                )

    async def test_simple_set_activity(self, workflow_env, dsl_activities):
        """Test simple set activity in DSL task."""
        client = workflow_env.client
        task_queue_name = f"test-set-{uuid4()}"

        # Create a simple workflow that just sets a value
        simple_workflow = Workflow.model_validate(
            {
                "document": {
                    "dsl": "1.0.0",
                    "namespace": "default",
                    "name": "simple-set-test",
                    "version": "0.1.0",
                },
                "do": [
                    {
                        "setTestValue": {
                            "set": {
                                "test_field": "test_value",
                                "timestamp": "${ $runtime.timestamp }",
                            }
                        }
                    }
                ],
            }
        )

        async with Worker(
            client,
            task_queue=task_queue_name,
            workflows=[DSLWorkflow],
            activities=[
                dsl_activities.task,
                dsl_activities.runtime_expression,
            ],
        ):
            dsl_input = DSLInput(workflow=simple_workflow, variables={})

            workflow_id = str(uuid4())
            result = await asyncio.wait_for(
                client.execute_workflow(
                    DSLWorkflow.run,
                    dsl_input,
                    id=workflow_id,
                    task_queue=task_queue_name,
                ),
                timeout=30.0,
            )

            # Verify simple workflow worked
            assert result is not None
            assert isinstance(result, dict)

            output = result.get("$output", {})
            assert "test_field" in output
            assert output["test_field"] == "test_value"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
