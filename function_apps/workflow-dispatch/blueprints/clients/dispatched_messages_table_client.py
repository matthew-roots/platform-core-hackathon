"""
Azure Table Storage client for accessing the dispatchedMessages table.

This module provides an async client for connecting to and interacting with
the Azure Table Storage table used for tracking dispatched messages.
"""

import os

from azure.core.credentials import AzureNamedKeyCredential
from azure.data.tables.aio import TableClient
from azure.identity.aio import DefaultAzureCredential

# Environment variables for Azure Table Storage configuration
TABLE_STORAGE_CONNECTION_STRING = os.getenv(
    "AZURE_TABLE_STORAGE_CONNECTION_STRING"
) or os.getenv("AZURE_STORAGE_CONNECTION_STRING")
TABLE_STORAGE_ACCOUNT_NAME = os.getenv("AZURE_TABLE_STORAGE_ACCOUNT_NAME")
TABLE_STORAGE_ACCOUNT_KEY = os.getenv("AZURE_TABLE_STORAGE_ACCOUNT_KEY")
TABLE_STORAGE_ACCOUNT_URL = os.getenv("AZURE_TABLE_STORAGE_ACCOUNT_URL")

# Table name for dispatched messages
DISPATCHED_MESSAGES_TABLE_NAME = "dispatchedMessages"

# Global client instances
_table_client: TableClient | None = None


def get_client() -> TableClient:
    """
    Get or create an async TableClient instance for the dispatchedMessages table.

    Returns:
        TableClient: The async table client instance for dispatchedMessages table

    Raises:
        ValueError: If required configuration is missing
        Exception: If client creation fails
    """
    global _table_client

    if _table_client is not None:
        return _table_client

    try:
        # Option 1: Use connection string (preferred for local development)
        if TABLE_STORAGE_CONNECTION_STRING:
            _table_client = TableClient.from_connection_string(
                conn_str=TABLE_STORAGE_CONNECTION_STRING,
                table_name=DISPATCHED_MESSAGES_TABLE_NAME,
            )
        # Option 2: Use account name and key
        elif TABLE_STORAGE_ACCOUNT_NAME and TABLE_STORAGE_ACCOUNT_KEY:
            credential = AzureNamedKeyCredential(
                name=TABLE_STORAGE_ACCOUNT_NAME, key=TABLE_STORAGE_ACCOUNT_KEY
            )
            account_url = (
                TABLE_STORAGE_ACCOUNT_URL
                or f"https://{TABLE_STORAGE_ACCOUNT_NAME}.table.core.windows.net"
            )
            _table_client = TableClient(
                endpoint=account_url,
                table_name=DISPATCHED_MESSAGES_TABLE_NAME,
                credential=credential,
            )
        # Option 3: Use managed identity (for production Azure environments)
        elif TABLE_STORAGE_ACCOUNT_NAME:
            account_url = (
                TABLE_STORAGE_ACCOUNT_URL
                or f"https://{TABLE_STORAGE_ACCOUNT_NAME}.table.core.windows.net"
            )
            _table_client = TableClient(
                endpoint=account_url,
                table_name=DISPATCHED_MESSAGES_TABLE_NAME,
                credential=DefaultAzureCredential(),
            )
        else:
            raise ValueError(
                "Azure Table Storage configuration is missing. Please provide either:\n"
                "- AZURE_TABLE_STORAGE_CONNECTION_STRING, or\n"
                "- AZURE_TABLE_STORAGE_ACCOUNT_NAME (with optional key/URL)"
            )

        return _table_client

    except Exception as e:
        raise Exception(
            f"Failed to create TableClient for {DISPATCHED_MESSAGES_TABLE_NAME}: {str(e)}"
        )


async def ensure_table_exists() -> None:
    """
    Ensure the dispatchedMessages table exists, creating it if necessary.

    Raises:
        Exception: If table creation fails
    """
    try:
        table_client: TableClient = get_client()
        await table_client.create_table()
    except Exception as e:
        raise Exception(f"Failed to ensure table exists: {str(e)}")


async def close_client() -> None:
    """
    Close the async table client connection.

    This should be called when the application is shutting down to properly
    close the async client connections.
    """
    global _table_client
    if _table_client is not None:
        await _table_client.close()
        _table_client = None


def reset_client() -> None:
    """
    Reset the global client instance.

    This is useful for testing or when configuration changes.
    Note: This does not close the client connection - use close_client() for that.
    """
    global _table_client
    _table_client = None
