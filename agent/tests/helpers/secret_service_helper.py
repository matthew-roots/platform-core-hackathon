"""
Secrets Service Helper for Integration Tests
==========================================

Helper to manage mock secrets service for agent workflow integration tests.
Uses the existing MockSecretService from agent/mocks/secretservice.py.
"""

from typing import Dict, Optional
from contextlib import asynccontextmanager
from unittest.mock import patch, AsyncMock
from ...mocks.secretservice import MockSecretService


class SecretsServiceHelper:
    def __init__(self):
        self.mock_service: Optional[MockSecretService] = None
        self.default_namespace = "test-environment"
        self.mock_secrets = {
            "MSGRAPH_CLIENT_SECRET": "mock-msgraph-secret-value-12345",
            "TEST_SECRET": "mock-test-secret-value-67890",
            "GUIDEWIRE_MOCK": "mock-guidewire-api-key-abcdef",
            "API_KEY": "mock-api-key-value-xyz789",
            "WORKFLOW_TEST_SECRET": "mock-workflow-secret-123",
        }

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
        all_secrets = self.mock_secrets.copy()
        if custom_secrets:
            all_secrets.update(custom_secrets)

        # Set up the mock service with Azure Table Storage emulation
        self.mock_service = MockSecretService()
        try:
            async with self.mock_service:
                # Populate the mock service with test secrets
                await self._populate_secrets(test_namespace, all_secrets)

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

    async def _populate_secrets(self, namespace: str, secrets: Dict[str, str]) -> None:
        """Populate the mock service with test secrets."""
        for key, value in secrets.items():
            await self.mock_service.set_secret(namespace, key, value)

    async def add_secret(
        self, key: str, value: str, namespace: Optional[str] = None
    ) -> None:
        """Add a secret to the mock service during testing."""
        if not self.mock_service:
            raise RuntimeError(
                "Mock service not initialized. Use within setup_mock_secrets_service context."
            )

        test_namespace = namespace or self.default_namespace
        await self.mock_service.set_secret(test_namespace, key, value)

    async def get_secret(
        self, key: str, namespace: Optional[str] = None
    ) -> Optional[str]:
        """Get a secret from the mock service."""
        if not self.mock_service:
            raise RuntimeError(
                "Mock service not initialized. Use within setup_mock_secrets_service context."
            )

        test_namespace = namespace or self.default_namespace
        return await self.mock_service.get_secret(test_namespace, key)

    async def remove_secret(self, key: str, namespace: Optional[str] = None) -> None:
        """Remove a secret from the mock service."""
        if not self.mock_service:
            raise RuntimeError(
                "Mock service not initialized. Use within setup_mock_secrets_service context."
            )

        test_namespace = namespace or self.default_namespace
        await self.mock_service.delete_secret(test_namespace, key)

    def get_available_secrets(self) -> Dict[str, str]:
        """Get the current set of available mock secrets."""
        return self.mock_secrets.copy()


# Convenience functions for direct use in tests
async def setup_test_secrets(
    custom_secrets: Optional[Dict[str, str]] = None, namespace: str = "test-environment"
):
    """
    Convenience function to create and setup a secrets service helper.

    Usage:
        async with setup_test_secrets({"CUSTOM_KEY": "custom_value"}) as helper:
            # Your test code here
            pass
    """
    helper = SecretsServiceHelper()
    return helper.setup_mock_secrets_service(custom_secrets, namespace)
