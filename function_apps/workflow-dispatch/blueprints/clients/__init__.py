"""
Client modules for external service connections.

This package contains client modules for connecting to various external services
like Temporal, Azure Table Storage, and other services used by the function app.
"""

from .temporal_client import get_temporal_client
from .dispatched_messages_table_client import (
    get_client as get_dispatched_messages_table_client,
    ensure_table_exists,
    close_client as close_dispatched_messages_client,
    reset_client as reset_dispatched_messages_client,
    DISPATCHED_MESSAGES_TABLE_NAME,
)

__all__ = [
    "get_temporal_client",
    "get_dispatched_messages_table_client",
    "ensure_table_exists",
    "close_dispatched_messages_client",
    "reset_dispatched_messages_client",
    "DISPATCHED_MESSAGES_TABLE_NAME",
]
