"""
HTTP Activities Integration Tests
================================

Tests for HTTP-based activities including GET requests and POST uploads.
"""

import pytest
import asyncio
from uuid import uuid4
from temporalio.worker import Worker

from dsl.models import Workflow
from dsl.classes import DSLInput
from worker.workflows import DSLWorkflow


@pytest.mark.asyncio
class TestHTTPActivities:
    """Tests for HTTP activity execution."""

    async def test_simple_http_activity(self, workflow_env, dsl_activities):
        """Test simple HTTP activity execution."""
        client = workflow_env.client
        task_queue_name = f"test-http-{uuid4()}"

        # Create a simple DSL task with HTTP activity using the same reliable endpoint as the working test
        simple_workflow = Workflow.model_validate(
            {
                "document": {
                    "dsl": "1.0.0",
                    "namespace": "default",
                    "name": "simple-http-test",
                    "version": "0.1.0",
                },
                "do": [
                    {
                        "httpTest": {
                            "call": "http",
                            "with": {
                                "method": "get",
                                "endpoint": "https://postman-echo.com/get",
                            },
                            "output": {"as": {"response_data": "${ . }"}},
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
            try:
                result = await asyncio.wait_for(
                    client.execute_workflow(
                        DSLWorkflow.run,
                        dsl_input,
                        id=workflow_id,
                        task_queue=task_queue_name,
                    ),
                    timeout=30.0,
                )

                # Verify the HTTP activity completed
                assert result is not None
                assert isinstance(result, dict)

                output = result.get("$output", {})
                assert "response_data" in output

            except asyncio.TimeoutError:
                pytest.fail("HTTP activity execution timed out after 30 seconds")
            except Exception as e:
                pytest.fail(f"HTTP activity execution failed: {e}")

    async def test_guidewire_upload_activity(self, workflow_env, dsl_activities):
        """Test HTTP POST activity for uploading data to Guidewire."""
        client = workflow_env.client
        task_queue_name = f"test-http-endpoints-{uuid4()}"

        # Create a simple HTTP POST activity simulating Guidewire upload
        guidewire_upload_workflow = Workflow.model_validate(
            {
                "document": {
                    "dsl": "1.0.0",
                    "namespace": "default",
                    "name": "guidewire-upload-test",
                    "version": "0.1.0",
                },
                "do": [
                    {
                        "upload_to_guidewire": {
                            "call": "http",
                            "with": {
                                "method": "post",
                                "endpoint": "https://postman-echo.com/post",
                                "headers": {"Content-Type": "application/json"},
                                "body": {
                                    "test_data": "integration_test",
                                    "timestamp": "${ $runtime.timestamp }",
                                },
                            },
                            "output": {"as": {"guidewire_response": "${ . }"}},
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
            dsl_input = DSLInput(workflow=guidewire_upload_workflow, variables={})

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

            # Verify the Guidewire upload simulation worked
            assert result is not None
            assert isinstance(result, dict)

            output = result.get("$output", {})
            assert "guidewire_response" in output

            # Verify the response contains the expected data structure from mock endpoint
            response = output["guidewire_response"]
            assert (
                "data" in response or "json" in response
            )  # Postman echo response structure


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
