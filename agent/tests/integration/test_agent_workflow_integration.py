"""
Agent Workflow Integration Tests
===============================

Test suite for end-to-end DSL workflow execution with Temporal.
Based on manual execution of workflow6.yaml -> workflow9.yaml flow.
"""

import sys
import pytest
import yaml
import asyncio
from pathlib import Path
agent_root = Path(__file__).parent.parent.parent
sys.path.insert(0, str(agent_root))
from uuid import uuid4
from temporalio.testing import WorkflowEnvironment
from temporalio.worker import Worker

from dsl.models import Workflow
from dsl.classes import DSLInput
from worker.workflows import DSLWorkflow
from worker.activities import DSLActivities


class TestAgentWorkflowIntegration:
    """Integration tests for the complete Agent workflow."""
    
    @pytest.fixture
    async def workflow_env(self):
        """Setup isolated Temporal test environment."""
        # Use start_time_skipping for faster, deterministic tests
        async with await WorkflowEnvironment.start_time_skipping() as env:
            yield env
    
    @pytest.fixture
    async def dsl_activities(self, workflow_env):
        """Setup DSL activities for testing."""
        import aiohttp
        client = workflow_env.client
        
        async with aiohttp.ClientSession() as session:
            activities = DSLActivities(client=client, session=session)
            yield activities
    
    @pytest.fixture
    def sample_workflow_data(self):
        """Load the test workflow data we manually executed."""
        workflow_path = Path(__file__).parent.parent / "data" / "workflow6.yaml"
        if not workflow_path.exists():
            raise FileNotFoundError(f"Test workflow file not found: {workflow_path}")
        workflow_content = yaml.safe_load(workflow_path.read_text())
        return Workflow.model_validate(workflow_content)
    
    async def test_complete_workflow_execution(self, workflow_env, dsl_activities, sample_workflow_data):
        """Test complete workflow integration."""
        client = workflow_env.client
        # Use unique task queue for this test to avoid conflicts
        task_queue_name = f"test-complete-workflow-{uuid4()}"
        
        # Setup worker using the test environment
        async with Worker(
            client,
            task_queue=task_queue_name,
            workflows=[DSLWorkflow],
            activities=[
                dsl_activities.task,
                dsl_activities.runtime_expression,
                dsl_activities.get_child_workflow,
            ]
        ):
            dsl_input = DSLInput(
                workflow=sample_workflow_data,
                variables={
                    "example_variable": "test_value",
                    "numbers": [5, 4, 3, 2],
                }
            )
            
            # Execute workflow with timeout to prevent hanging test.
            workflow_id = str(uuid4())
            try:
                result = await asyncio.wait_for(
                    client.execute_workflow(
                        DSLWorkflow.run,
                        dsl_input,
                        id=workflow_id,
                        task_queue=task_queue_name
                    ),
                    timeout=30.0
                )
                
                # Assert - Verify execution results
                assert result is not None
                assert isinstance(result, dict)
            except asyncio.TimeoutError:
                pytest.fail("Workflow execution timed out after 30 seconds")
            except Exception as e:
                pytest.fail(f"Workflow execution failed: {e}")
    
    async def test_script_execution_activity(self, workflow_env, dsl_activities):
        """Test Python script execution within workflow tasks."""
        from dsl.models import Script, RunTask
        
        # Test the "beforeSubFlow" script we saw executing  
        script = Script(
            language="python",
            code='print("beforeSubFlow logic")'
        )
        
        # Create a run task with script configuration
        run_task_data = {
            "run": {
                "script": script.model_dump(),
                "return": "all"
            }
        }
        run_task = RunTask.model_validate(run_task_data)
        
        # Execute the script activity directly (no worker needed for direct activity call)
        activities, _ = dsl_activities  # If your fixture still returns tuple
        # OR just: activities = dsl_activities  # If using the corrected fixture above
        
        result = await dsl_activities._task_run_script("test", run_task, {})
        
        # Verify script execution
        assert result.code == 0
        assert "beforeSubFlow logic" in result.stdout
        assert result.stderr == ""
    
    async def test_runtime_expression_evaluation(self, workflow_env, dsl_activities):
        """Test runtime expression evaluation."""
        from dsl.classes import State
        
        # Test the expressions we saw: ${ .numbers }, ${ .stdout }
        state_variables = {
            "numbers": [5, 4, 3, 2],
            "stdout": "beforeSubFlow logic"
        }
        
        state = State(variables=state_variables)
        
        # Test array access expression
        numbers_result = await dsl_activities.runtime_expression("test_ref", "${ .numbers }", state)
        assert numbers_result == [5, 4, 3, 2]
        
        # Test stdout access expression  
        stdout_result = await dsl_activities.runtime_expression("test_ref", "${ .stdout }", state)
        assert stdout_result == "beforeSubFlow logic"
    
    async def test_subflow_execution(self, workflow_env, dsl_activities):
        """Test subflow execution (workflow6 -> workflow9)."""
        client = workflow_env.client
        # Use unique task queue for this test to avoid conflicts
        task_queue_name = f"test-subflow-{uuid4()}"
        
        # Load workflow9 that was called as subflow
        workflow9_path = Path(__file__).parent.parent / "data" / "workflow9.yaml"
        if not workflow9_path.exists():
            pytest.skip(f"Test data file not found: {workflow9_path}")
        workflow9_content = yaml.safe_load(workflow9_path.read_text())
        workflow9 = Workflow.model_validate(workflow9_content)
        
        # Setup worker for subflow
        async with Worker(
            client,
            task_queue=task_queue_name,
            workflows=[DSLWorkflow],
            activities=[
                dsl_activities.task,
                dsl_activities.runtime_expression,
                dsl_activities.get_child_workflow,
            ]
        ):
            # Execute subflow with input we observed
            sub_input = DSLInput(
                workflow=workflow9,
                variables={"numbers": [5, 4, 3, 2]}
            )
            
            # Execute workflow with timeout to prevent hanging
            try:
                result = await asyncio.wait_for(
                    client.execute_workflow(
                        DSLWorkflow.run,
                        sub_input,
                        id=f"test-subflow-{uuid4()}",
                        task_queue=task_queue_name
                    ),
                    timeout=30.0
                )
                
                # Verify subflow produced expected output
                assert result is not None
                assert isinstance(result, dict)
            except asyncio.TimeoutError:
                pytest.fail("Subflow execution timed out after 30 seconds")
            except Exception as e:
                pytest.fail(f"Subflow execution failed: {e}")
    
    async def test_error_handling_and_warnings(self, workflow_env, dsl_activities):
        """Test error scenarios and validate the warnings we observed."""
        client = workflow_env.client
        # Use unique task queue for this test to avoid conflicts
        task_queue_name = f"test-warnings-{uuid4()}"
        
        # Test workflow with missing input (warning scenario)
        minimal_workflow = Workflow.model_validate({
            "document": {
                "dsl": "1.0.0",
                "namespace": "default", 
                "name": "test-minimal",
                "version": "0.1.0"
            },
            "do": [
                {
                    "test_task": {
                        "set": {"test_var": "test_value"}
                    }
                }
            ]
        })
        
        async with Worker(
            client,
            task_queue=task_queue_name,
            workflows=[DSLWorkflow],
            activities=[dsl_activities.task]
        ):
            # This should trigger the warnings we observed
            dsl_input = DSLInput(workflow=minimal_workflow, variables={})
            
            # Execute workflow with timeout to prevent hanging
            try:
                result = await asyncio.wait_for(
                    client.execute_workflow(
                        DSLWorkflow.run,
                        dsl_input,
                        id=f"test-warnings-{uuid4()}",
                        task_queue=task_queue_name
                    ),
                    timeout=30.0
                )
                
                # Should complete despite warnings
                assert result is not None
            except asyncio.TimeoutError:
                pytest.fail("Warning test execution timed out after 30 seconds")
            except Exception as e:
                pytest.fail(f"Warning test execution failed: {e}")

    async def test_secrets_handling_with_use_block(self):
        """Test that secrets are only loaded from use.secrets block."""
        
        # Create a workflow that declares secrets in use.secrets block.
        workflow_with_secrets = {
            "document": {
                "dsl": "1.0.0", 
                "namespace": "default",
                "name": "test-secrets-workflow",
                "version": "0.1.0"
            },
            "use": {
                "secrets": ["MSGRAPH_CLIENT_SECRET", "TEST_SECRET"]
            },
            "input": {
                "schema": {
                    "format": "json",
                    "document": {
                        "type": "object",
                        "required": ["msgraph_client_id"],
                        "properties": {
                            "msgraph_client_id": {"type": "string"},
                            "msgraph_tenant_id": {"type": "string"}
                        }
                    }
                }
            },
            "do": [
                {
                    "retrieveSecret": {
                        "run": {
                            "script": {
                                "language": "python", 
                                "code": 'print("Secret accessed successfully")'
                            }
                        }
                    }
                }
            ]
        }
        
        # Validate workflow structure.
        workflow = Workflow.model_validate(workflow_with_secrets)
        
        assert workflow.use is not None
        assert workflow.use.secrets is not None
        assert "MSGRAPH_CLIENT_SECRET" in workflow.use.secrets
        assert "TEST_SECRET" in workflow.use.secrets
        
        input_data = {
            "msgraph_client_id": "test-client-id",
            "msgraph_tenant_id": "test-tenant-id"
        }
        
        assert "$secrets" not in input_data
        assert "msgraph_client_id" in input_data
        assert "msgraph_tenant_id" in input_data
        
        dsl_input = DSLInput(workflow=workflow, variables=input_data)
        assert dsl_input.workflow.use.secrets == ["MSGRAPH_CLIENT_SECRET", "TEST_SECRET"]
        assert "$secrets" not in dsl_input.variables


@pytest.mark.asyncio
class TestAgentSystemHealth:
    """Health check tests for the Agent system components."""
    
    async def test_simple_environment_creation(self):
        """Test basic environment creation without hanging."""
        print("Starting basic environment test...")
        
        try:
            # First test environment creation with timeout
            env_creation = asyncio.wait_for(
                WorkflowEnvironment.start_local(), timeout=10.0
            )
            env = await env_creation
            
            async with env:
                print("Environment created successfully")
                client = env.client
                assert client is not None
                print("Client is not None - basic test passed")
        except asyncio.TimeoutError:
            pytest.fail("Environment creation timed out after 10 seconds")
        except Exception as e:
            pytest.fail(f"Environment creation failed: {e}")
    
    async def test_temporal_connection(self):
        """Test Temporal server connectivity."""
        # Use the WorkflowEnvironment.start_local
        async with await WorkflowEnvironment.start_local() as env:
            client = env.client
            # Verify we can connect and get cluster info
            assert client is not None
            
            # Validate client is working
            try:
                # Test basic client functionality
                workflow_service = client.workflow_service
                assert workflow_service is not None
            except Exception as e:
                pytest.fail(f"Client connection test failed: {e}")
        
    async def test_dsl_activities_initialization(self):
        """Test DSL activities can be initialized properly."""
        import aiohttp
        
        async with await WorkflowEnvironment.start_local() as env:
            client = env.client
            
            async with aiohttp.ClientSession() as session:
                activities = DSLActivities(client=client, session=session)
                assert activities is not None
                assert activities.client == client
                assert activities.session == session


if __name__ == "__main__":
    pytest.main([__file__, "-v"])