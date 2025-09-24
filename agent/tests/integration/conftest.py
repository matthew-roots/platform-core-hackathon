"""
Shared fixtures for integration tests.
======================================

Common fixtures and test utilities for document AI integration tests.
"""

import os
import pytest
import pytest_asyncio
import yaml
from pathlib import Path
from temporalio.testing import WorkflowEnvironment
from temporalio.contrib.pydantic import pydantic_data_converter

# Set required environment variables before importing activities
os.environ.setdefault("ORGANIZATION_ID", "test-org-id")
os.environ.setdefault("WORKSPACE_ID", "test-workspace-id")
os.environ.setdefault("ENCORE_API_URL", "http://localhost:4000")
os.environ.setdefault("CREATED_BY", "test-user")

from dsl.models import Workflow
from worker.activities import DSLActivities


class IntegrationTestFixtures:
    """Shared fixtures for all integration tests."""

    @pytest_asyncio.fixture(scope="function")
    async def workflow_env(self):
        """Setup isolated Temporal test environment with Pydantic v2 support."""
        env = await WorkflowEnvironment.start_local(
            data_converter=pydantic_data_converter
        )
        try:
            yield env
        finally:
            await env.shutdown()

    @pytest_asyncio.fixture(scope="function")
    async def dsl_activities(self, workflow_env):
        """Setup DSL activities for testing."""
        import aiohttp

        client = workflow_env.client

        session = aiohttp.ClientSession()
        try:
            activities = DSLActivities(client=client, session=session)
            yield activities
        finally:
            await session.close()

    @pytest.fixture
    def load_doc_ai_workflow(self):
        """Load doc_ai.yaml workflow."""
        workflow_path = Path(__file__).parent.parent / "data" / "doc_ai.yaml"
        if not workflow_path.exists():
            pytest.skip(f"Test data file not found: {workflow_path}")

        workflow_content = yaml.safe_load(workflow_path.read_text())
        return Workflow.model_validate(workflow_content)

    @pytest.fixture
    def load_doc_ai_split_workflow(self):
        """Load doc_ai_split.yaml workflow."""
        workflow_path = Path(__file__).parent.parent / "data" / "doc_ai_split.yaml"
        workflow_content = yaml.safe_load(workflow_path.read_text())
        return Workflow.model_validate(workflow_content)

    @pytest.fixture
    def load_hackathon_workflow(self):
        """Load workflow-hackathon-wk1.yaml workflow."""
        workflow_path = (
            Path(__file__).parent.parent / "data" / "workflow-hackathon-wk1.yaml"
        )
        workflow_content = yaml.safe_load(workflow_path.read_text())
        return Workflow.model_validate(workflow_content)


# Make the fixtures available globally
fixtures = IntegrationTestFixtures()
workflow_env = fixtures.workflow_env
dsl_activities = fixtures.dsl_activities
load_doc_ai_workflow = fixtures.load_doc_ai_workflow
load_doc_ai_split_workflow = fixtures.load_doc_ai_split_workflow
load_hackathon_workflow = fixtures.load_hackathon_workflow
