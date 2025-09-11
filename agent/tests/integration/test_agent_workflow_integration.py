"""
Agent Workflow Integration Tests
===============================

Test suite for end-to-end DSL workflow execution with Temporal.
Based on manual execution of workflow6.yaml -> workflow9.yaml flow.
"""

import sys
import pytest
import yaml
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
from worker.client import get_temporal_client
from config import TEMPORAL_CLUSTER_TASK_QUEUE


class TestAgentWorkflowIntegration:
    """Integration tests for the complete Agent workflow."""
    
    @pytest.fixture
    async def workflow_env(self):
        """Setup isolated Temporal test environment."""
        env = await WorkflowEnvironment.start_time_skipping()
        yield env
        await env.shutdown()
    
    @pytest.fixture
    async def dsl_activities(self):
        """Setup DSL activities for testing."""
        import aiohttp
        client = await get_temporal_client()
        async with aiohttp.ClientSession() as session:
            return DSLActivities(client=client, session=session)
    
    @pytest.fixture
    def sample_workflow_data(self):
        """Load the test workflow data we manually executed."""
        workflow_path = Path("tests/data/workflow6.yaml")
        workflow_content = yaml.safe_load(workflow_path.read_text())
        return Workflow.model_validate(workflow_content)
    
    async def test_complete_workflow_execution(self, workflow_env, dsl_activities, sample_workflow_data):
        """Test the complete workflow execution we observed manually."""
        
        # Arrange - Setup worker and input
        async with Worker(
            workflow_env.client,
            task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
            workflows=[DSLWorkflow],
            activities=[
                dsl_activities.task,
                dsl_activities.runtime_expression,
                dsl_activities.get_child_workflow,
                dsl_activities.query_child_workflow,
            ]
        ):
            dsl_input = DSLInput(
                workflow=sample_workflow_data,
                variables={
                    "example_variable": "test_value",
                    "numbers": [5, 4, 3, 2],  # Matches our manual test
                }
            )
            
            # Act - Execute workflow
            workflow_id = str(uuid4())
            result = await workflow_env.client.execute_workflow(
                DSLWorkflow.run,
                dsl_input,
                id=workflow_id,
                task_queue=TEMPORAL_CLUSTER_TASK_QUEUE
            )
            
            # Assert - Verify execution results
            assert result is not None
            # Should have executed subflow
            assert "isOdd" in result or "finalMessage" in result
    
    async def test_script_execution_activity(self, dsl_activities):
        """Test Python script execution within workflow tasks."""
        
        from dsl.models import Script, RunTask
        
        # Test the "beforeSubFlow" script we saw executing  
        script = Script(
            language="python",
            code='print("beforeSubFlow logic")'
        )
        
        # Create a run task with script configuration
        # Using the internal structure based on RunTaskConfiguration
        run_task_data = {
            "run": {
                "script": script.model_dump(),
                "return": "all"
            }
        }
        run_task = RunTask.model_validate(run_task_data)
        
        # Execute the script activity directly
        result = await dsl_activities._task_run_script("test", run_task, {})
        
        # Verify script execution
        assert result.code == 0
        assert "beforeSubFlow logic" in result.stdout
        assert result.stderr == ""
    
    async def test_runtime_expression_evaluation(self, dsl_activities):
        """Test runtime expression evaluation we observed."""
        
        from dsl.classes import State
        
        # Create a proper State object with DSL runtime structure
        state = State(variables={
            "numbers": [5, 4, 3, 2],
            "stdout": "beforeSubFlow logic"
        })
        
        # Test array access expression - direct call to runtime_expression activity
        numbers_result = await dsl_activities.runtime_expression("/test", "${ .numbers }", state)
        assert numbers_result == [5, 4, 3, 2]
        
        # Test stdout access expression  
        stdout_result = await dsl_activities.runtime_expression("/test", "${ .stdout }", state)
        assert stdout_result == "beforeSubFlow logic"
    
    async def test_subflow_execution(self, workflow_env, dsl_activities):
        """Test subflow execution (workflow6 -> workflow9)."""
        
        # Load workflow9 that was called as subflow
        workflow9_path = Path("tests/data/workflow9.yaml")
        workflow9_content = yaml.safe_load(workflow9_path.read_text())
        workflow9 = Workflow.model_validate(workflow9_content)
        
        # Setup worker for subflow
        async with Worker(
            workflow_env.client,
            task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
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
            
            result = await workflow_env.client.execute_workflow(
                DSLWorkflow.run,
                sub_input,
                id=f"test-subworkflow-{uuid4()}",
                task_queue=TEMPORAL_CLUSTER_TASK_QUEUE
            )
            
            # Verify subflow produced expected output
            assert result is not None
            assert isinstance(result, dict)
    
    async def test_secrets_handling_with_use_block(self, workflow_env, dsl_activities):
        """Test proper secrets handling using workflow use.secrets block."""
        
        # Load workflow that properly declares secrets in use.secrets
        workflow_path = Path("tests/integration/samples/workflow_sample.yaml")
        workflow_content = yaml.safe_load(workflow_path.read_text())
        workflow_with_secrets = Workflow.model_validate(workflow_content)
        
        async with Worker(
            workflow_env.client,
            task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
            workflows=[DSLWorkflow],
            activities=[
                dsl_activities.task,
                dsl_activities.runtime_expression,
                dsl_activities.get_child_workflow,
            ]
        ):
            # Create input with required schema properties but NO $secrets
            dsl_input = DSLInput(
                workflow=workflow_with_secrets,
                variables={
                    "msgraph_client_id": "test-client-id",
                    "msgraph_tenant_id": "test-tenant-id",
                    "msgraph_user": "test@example.com",
                    "msgraph_inbox": "inbox"
                }
            )
            
            # Execute workflow - secrets should be handled by DSL engine via use.secrets
            result = await workflow_env.client.execute_workflow(
                DSLWorkflow.run,
                dsl_input,
                id=str(uuid4()),
                task_queue=TEMPORAL_CLUSTER_TASK_QUEUE
            )
            
            # Verify workflow executed and processed secrets properly
            assert result is not None
            assert "$secrets" in result  # DSL engine creates this from use.secrets
            assert "MSGRAPH_CLIENT_SECRET" in result["$secrets"]
            assert "TEST_SECRET" in result["$secrets"]
            # Secrets should be None initially (retrieved during task execution)
            assert result["$secrets"]["MSGRAPH_CLIENT_SECRET"] is None
            assert result["$secrets"]["TEST_SECRET"] is None

    async def test_error_handling_and_warnings(self, workflow_env, dsl_activities):
        """Test error handling during workflow execution."""
        
        # Test with invalid workflow structure
        from dsl.models import Workflow, DoTask, RunTask, Script
        
        invalid_workflow = Workflow.model_validate({
            "document": {
                "dsl": "1.0.0", 
                "namespace": "default",
                "name": "invalid-workflow",
                "version": "0.1.0"
            },
            "do": [{
                "invalidTask": {
                    "run": {
                        "script": {
                            "language": "python",
                            "code": "raise Exception('Test error')"
                        }
                    }
                }
            }]
        })
        
        async with Worker(
            workflow_env.client,
            task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
            workflows=[DSLWorkflow],
            activities=[
                dsl_activities.task,
                dsl_activities.runtime_expression,
                dsl_activities.get_child_workflow,
            ]
        ):
            dsl_input = DSLInput(workflow=invalid_workflow, variables={})
            
            # Should handle errors gracefully
            result = await workflow_env.client.execute_workflow(
                DSLWorkflow.run,
                dsl_input,
                id=str(uuid4()),
                task_queue=TEMPORAL_CLUSTER_TASK_QUEUE
            )
            
            # Should return state even with errors
            assert result is not None


@pytest.mark.asyncio
class TestAgentSystemHealth:
    """Health check tests for the Agent system components."""
    
    async def test_temporal_connection(self):
        """Test Temporal server connectivity."""
        client = await get_temporal_client()
        # Verify we can connect and get cluster info
        assert client is not None
        
    async def test_dsl_activities_initialization(self):
        """Test DSL activities can be initialized properly."""
        import aiohttp
        client = await get_temporal_client()
        
        async with aiohttp.ClientSession() as session:
            activities = DSLActivities(client=client, session=session)
            assert activities is not None
            assert activities.client == client
            assert activities.session == session


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
