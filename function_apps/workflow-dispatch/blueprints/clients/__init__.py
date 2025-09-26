"""
Client modules for external service connections.

This package contains client modules for connecting to various external services
like Temporal, Azure Table Storage, and other services used by the function app.
"""

from .dispatched_messages_table_client import (
    DISPATCHED_MESSAGES_TABLE_NAME,
    ensure_table_exists,
)
from .dispatched_messages_table_client import (
    close_client as close_dispatched_messages_client,
)
from .dispatched_messages_table_client import (
    get_client as get_dispatched_messages_table_client,
)
from .dispatched_messages_table_client import (
    reset_client as reset_dispatched_messages_client,
)
from .temporal_client import get_temporal_client

__all__ = [
    "get_temporal_client",
    "get_dispatched_messages_table_client",
    "ensure_table_exists",
    "close_dispatched_messages_client",
    "reset_dispatched_messages_client",
    "DISPATCHED_MESSAGES_TABLE_NAME",
]
