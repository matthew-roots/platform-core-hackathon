"""
Secrets Service Integration Test Helper
======================================

Test orchestration helper that sets up MockSecretService and patches EncoreActivities
for agent workflow integration tests. This focuses on test setup/teardown only.
"""

from typing import Dict, Optional
from contextlib import asynccontextmanager
from unittest.mock import patch, AsyncMock
from ...mocks.secretservice import MockSecretService


# Default test secrets - can be overridden per test
DEFAULT_TEST_SECRETS = {
    "MSGRAPH_CLIENT_SECRET": "mock-msgraph-secret-value-12345",
    "TEST_SECRET": "mock-test-secret-value-67890",
    "GUIDEWIRE_MOCK": "mock-guidewire-api-key-abcdef",
    "API_KEY": "mock-api-key-value-xyz789",
    "WORKFLOW_TEST_SECRET": "mock-workflow-secret-123",
}


class SecretsServiceHelper:
    """
    Helper that sets up MockSecretService and patches EncoreActivities for integration tests.
    Delegates actual secret operations to MockSecretService directly.
    """

    def __init__(self):
        self.mock_service: Optional[MockSecretService] = None
        self.default_namespace = "test-environment"

    @asynccontextmanager
    async def setup_mock_secrets_service(
        self,
        custom_secrets: Optional[Dict[str, str]] = None,
        namespace: Optional[str] = None,
    ):
        """
        Context manager that sets up the mock secrets service and patches the EncoreActivities.
        Args:
            custom_secrets: Additional secrets to add for the test
            namespace: Custom namespace for secrets (defaults to test-environment)
        """
        # Use custom namespace if provided
        test_namespace = namespace or self.default_namespace

        # Merge default and custom secrets
        all_secrets = DEFAULT_TEST_SECRETS.copy()
        if custom_secrets:
            all_secrets.update(custom_secrets)

        # Set up the mock service with Azure Table Storage emulation
        self.mock_service = MockSecretService()
        try:
            async with self.mock_service:
                # Populate the mock service with test secrets
                for key, value in all_secrets.items():
                    await self.mock_service.set_secret(test_namespace, key, value)

                # Create mock functions that return the expected format
                async def mock_secrets_list_variables(token: str = None) -> dict:
                    """Mock the secrets list endpoint response"""
                    return {
                        "data": [
                            {"key": key, "scope": "environment"}
                            for key in all_secrets.keys()
                        ],
                        "total": len(all_secrets),
                    }

                async def mock_secrets_resolve_variables(token: str = None) -> dict:
                    """Mock the secrets resolve endpoint response"""
                    resolved_secrets = {}
                    for key in all_secrets.keys():
                        # Get the actual encrypted/decrypted value from mock service
                        secret_value = await self.mock_service.get_secret(
                            test_namespace, key
                        )
                        resolved_secrets[key] = secret_value
                    return resolved_secrets

                # Patch the EncoreActivities methods used in DSLActivities.task
                with patch(
                    "agent.worker.activities.EncoreActivities"
                ) as mock_encore_class:
                    # Create a mock instance that returns our async mocks
                    mock_instance = AsyncMock()
                    mock_instance.secrets_list_variables = AsyncMock(
                        side_effect=mock_secrets_list_variables
                    )
                    mock_instance.secrets_resolve_variables = AsyncMock(
                        side_effect=mock_secrets_resolve_variables
                    )
                    mock_encore_class.return_value = mock_instance

                    yield self

        except Exception as e:
            raise RuntimeError(f"Failed to setup mock secrets service: {e}") from e
        finally:
            self.mock_service = None

    @property
    def secrets_service(self) -> MockSecretService:
        """
        Direct access to the MockSecretService for test operations.

        Example:
            async with orchestrator.setup_mock_secrets_service() as helper:
                # Direct access to MockSecretService methods
                await helper.secrets_service.set_secret("namespace", "key", "value")
                value = await helper.secrets_service.get_secret("namespace", "key")
                await helper.secrets_service.delete_secret("namespace", "key")
        """
        if not self.mock_service:
            raise RuntimeError(
                "Mock service not initialized. Use within setup_mock_secrets_service context."
            )
        return self.mock_service

    def get_available_secrets(self) -> Dict[str, str]:
        """Get the current set of default test secrets."""
        return DEFAULT_TEST_SECRETS.copy()


# Convenience functions for direct use in tests
async def setup_test_secrets(
    custom_secrets: Optional[Dict[str, str]] = None, namespace: str = "test-environment"
):
    """
    Convenience function to create and setup a secrets service helper.

    Usage:
        async with setup_test_secrets({"CUSTOM_KEY": "custom_value"}) as helper:
            # Access MockSecretService directly: helper.secrets_service
            await helper.secrets_service.set_secret("test", "KEY", "value")
    """
    helper = SecretsServiceHelper()
    return helper.setup_mock_secrets_service(custom_secrets, namespace)
