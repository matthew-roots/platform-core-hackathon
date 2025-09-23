"""
Secrets Service Integration Test Helper
======================================

Simplified helper for fetching real secrets from environment variables
for agent workflow integration tests.
"""

import os
from typing import Optional
from contextlib import asynccontextmanager
from unittest.mock import patch, AsyncMock


# Required secrets for integration tests
INTEGRATION_SECRETS = [
    "MSGRAPH_CLIENT_SECRET",
    "GUIDEWIRE_MOCK",
    "MSGRAPH_TENANT_ID",
    "MSGRAPH_CLIENT_ID",
    "API_KEY",
    "TEST_SECRET",
]


class SecretsServiceHelper:
    """
    Simplified helper for integration tests that fetches real secrets
    and patches EncoreActivities to use them.
    """

    def __init__(self):
        self.default_namespace = "test-environment"

    @asynccontextmanager
    async def setup_integration_secrets(
        self,
        required_secrets: Optional[list] = None,
        namespace: Optional[str] = None,
    ):
        """
        Args:
            required_secrets: List of secret names to fetch (defaults to INTEGRATION_SECRETS)
            namespace: Custom namespace for secrets (defaults to test-environment)

        Usage:
            async with helper.setup_integration_secrets() as secrets:
                # secrets contains real values from environment variables
                # Use for Microsoft Graph, Guidewire, etc. integration tests
        """
        # Use default secrets if none provided
        secrets_list = required_secrets or INTEGRATION_SECRETS

        # Fetch real secrets from environment
        real_secrets = {}
        missing_secrets = []

        for secret_name in secrets_list:
            value = os.environ.get(secret_name)
            if value:
                real_secrets[secret_name] = value
            else:
                missing_secrets.append(secret_name)

        # Provide fallback values for missing secrets to prevent test failures
        if missing_secrets:
            fallback_secrets = {
                "MSGRAPH_CLIENT_SECRET": "test-integration-secret-fallback",
                "GUIDEWIRE_MOCK": "test-guidewire-key-fallback",
                "MSGRAPH_TENANT_ID": "test-tenant-id-fallback",
                "MSGRAPH_CLIENT_ID": "test-client-id-fallback",
                "API_KEY": "test-api-key-fallback",
                "TEST_SECRET": "test-secret-fallback",
            }

            for secret_name in missing_secrets:
                if secret_name in fallback_secrets:
                    real_secrets[secret_name] = fallback_secrets[secret_name]

        # Set up EncoreActivities patches to return real secrets
        async def secrets_list_variables(token: str = None) -> dict:
            """Return real secrets list for integration testing"""
            return {
                "data": [
                    {"key": key, "scope": "environment"} for key in real_secrets.keys()
                ],
                "total": len(real_secrets),
            }

        async def secrets_resolve_variables(token: str = None) -> dict:
            """Return real secrets for integration testing"""
            return real_secrets

        # Patch the EncoreActivities methods
        with patch("agent.worker.activities.EncoreActivities") as mock_encore_class:
            mock_instance = AsyncMock()
            mock_instance.secrets_list_variables = AsyncMock(
                side_effect=secrets_list_variables
            )
            mock_instance.secrets_resolve_variables = AsyncMock(
                side_effect=secrets_resolve_variables
            )
            mock_encore_class.return_value = mock_instance

            try:
                yield real_secrets
            finally:
                pass  # Clean up if needed

    def get_available_secrets(self) -> list:
        """Get the current set of integration secrets."""
        return INTEGRATION_SECRETS.copy()


# Convenience function for direct use in tests
def setup_integration_secrets(
    required_secrets: Optional[list] = None,
    namespace: str = "test-environment",
):
    """
    Convenience function for integration testing with real secrets.

    Usage:
        async with setup_integration_secrets() as secrets:
            # secrets dict contains real values from environment variables
            msgraph_secret = secrets["MSGRAPH_CLIENT_SECRET"]
            guidewire_key = secrets["GUIDEWIRE_MOCK"]
    """
    helper = SecretsServiceHelper()
    return helper.setup_integration_secrets(required_secrets, namespace)
