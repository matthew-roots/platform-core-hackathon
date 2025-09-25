"""
Test configuration for persistence integration tests.
"""

import pytest
from unittest.mock import AsyncMock, MagicMock
from typing import Dict, Any, Optional
from temporalio import activity


@pytest.fixture
def mock_signal_activity():
    """
    Mock the _signal_persistence_workflow activity for tests.
    
    This allows tests to work without needing actual Temporal connection.
    """
    async def mock_signal(
        signal_name: str, 
        signal_data: Dict[str, Any],
        persistence_workflow_id: Optional[str] = None
    ) -> None:
        """Mock signal activity that does nothing in tests."""
        # In tests, we'll handle signaling differently
        pass
    
    return mock_signal