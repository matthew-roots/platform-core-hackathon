"""
Tests for the dispatch_http Azure Function Blueprint.

This module provides comprehensive test coverage for the HTTP dispatch functionality,
including parameter extraction, request processing, Temporal workflow integration,
and error handling scenarios.
"""

import json
import logging
from base64 import b64decode
from unittest.mock import AsyncMock, Mock, patch

import azure.functions as func
import pytest
from temporalio.client import WorkflowHandle

from blueprints.dispatch_http import dispatch_http
from blueprints.dto.agent import (
    SourceType,
)


class TestDispatchHttp:
    """Test suite for the dispatch_http function."""

    @pytest.fixture
    def mock_context(self):
        """Create a mock Azure Function context."""
        context = Mock(spec=func.Context)
        context.invocation_id = "test-invocation-123"
        return context

    @pytest.fixture
    def mock_request(self):
        """Create a mock HTTP request with default values."""
        request = Mock(spec=func.HttpRequest)
        request.method = "POST"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {"Content-Type": "application/json"}
        request.route_params = {}
        request.params = {
            "organizationId": "org-123",
            "correlationId": "corr-456",
            "functionName": "test-function",
        }
        request.get_body.return_value = b'{"test": "data"}'
        return request

    @pytest.fixture
    def mock_temporal_client(self):
        """Create a mock Temporal client."""
        client = AsyncMock()
        workflow_handle = Mock(spec=WorkflowHandle)
        workflow_handle.id = "workflow-123"
        client.start_workflow.return_value = workflow_handle
        return client, workflow_handle

    @pytest.mark.asyncio
    async def test_dispatch_http_with_all_parameters(
        self,
        mock_request: Mock,
        mock_context: Mock,
        mock_temporal_client: tuple[AsyncMock, Mock],
    ):
        """Test dispatch_http with all query parameters provided."""
        client, workflow_handle = mock_temporal_client

        with (
            patch("blueprints.dispatch_http.get_temporal_client", return_value=client),
            patch(
                "blueprints.dispatch_http.TEMPORAL_CLUSTER_TASK_QUEUE",
                "test-task-queue",
            ),
        ):
            response = await dispatch_http(mock_request, mock_context)

        # Verify response structure
        assert response.status_code == 200
        assert response.mimetype == "application/json"

        response_data = json.loads(response.get_body())
        assert "workflow" in response_data
        assert response_data["workflow"]["id"] == "workflow-123"

        # Verify Temporal client was called with correct parameters
        client.start_workflow.assert_called_once()
        call_args = client.start_workflow.call_args

        assert call_args.kwargs["workflow"] == "TriggerWorkflow"
        assert call_args.kwargs["id"] is not None
        assert call_args.kwargs["task_queue"] is not None

        # Verify workflow input structure
        workflow_input = call_args.kwargs["arg"]
        assert workflow_input["organization_id"] == "org-123"
        assert workflow_input["correlation_id"] == "corr-456"
        assert workflow_input["function_context"]["function_name"] == "test-function"

    @pytest.mark.asyncio
    async def test_dispatch_http_without_optional_parameters(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test dispatch_http with only required organizationId parameter."""
        client, workflow_handle = mock_temporal_client

        # Create request with minimal parameters
        request = Mock(spec=func.HttpRequest)
        request.method = "GET"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {}
        request.route_params = {}
        request.params = {"organizationId": "org-456"}
        request.get_body.return_value = None

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            response = await dispatch_http(request, mock_context)

        response_data = json.loads(response.get_body())
        assert response_data["workflow"]["id"] == "workflow-123"

        # Verify workflow input with default values
        workflow_input = client.start_workflow.call_args.kwargs["arg"]
        assert workflow_input["organization_id"] == "org-456"
        assert workflow_input["correlation_id"] is not None  # Generated UUID
        assert workflow_input["function_context"]["function_name"] == ""

    @pytest.mark.asyncio
    async def test_dispatch_http_with_empty_organization_id(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test dispatch_http handles empty organizationId parameter."""
        client, _ = mock_temporal_client

        request = Mock(spec=func.HttpRequest)
        request.method = "POST"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {}
        request.route_params = {}
        request.params = {}  # No organizationId
        request.get_body.return_value = None

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            _ = await dispatch_http(request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]
        assert workflow_input["organization_id"] == ""

    @pytest.mark.asyncio
    async def test_dispatch_http_body_encoding(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test that request body is properly base64 encoded."""
        client, _ = mock_temporal_client
        test_body = b'{"complex": {"nested": "data"}, "array": [1, 2, 3]}'

        request = Mock(spec=func.HttpRequest)
        request.method = "POST"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {"Content-Type": "application/json"}
        request.route_params = {}
        request.params = {"organizationId": "org-123"}
        request.get_body.return_value = test_body

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            _ = await dispatch_http(request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]

        # Verify body was base64 encoded
        encoded_body = workflow_input["event"]["original_event"]["body"]
        assert encoded_body is not None

        # Decode and verify it matches original
        decoded_body = b64decode(encoded_body)
        assert decoded_body == test_body

    @pytest.mark.asyncio
    async def test_dispatch_http_no_body(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test dispatch_http handles requests without body."""
        client, _ = mock_temporal_client

        request = Mock(spec=func.HttpRequest)
        request.method = "GET"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {}
        request.route_params = {}
        request.params = {"organizationId": "org-123"}
        request.get_body.return_value = None

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            _ = await dispatch_http(request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]
        assert workflow_input["event"]["original_event"]["body"] is None

    @pytest.mark.asyncio
    async def test_dispatch_http_different_methods(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test dispatch_http handles different HTTP methods."""
        client, _ = mock_temporal_client

        for method in ["GET", "POST", "PUT", "DELETE", "PATCH"]:
            request = Mock(spec=func.HttpRequest)
            request.method = method
            request.url = "https://test.azurewebsites.net/dispatch"
            request.headers = {}
            request.route_params = {}
            request.params = {"organizationId": f"org-{method.lower()}"}
            request.get_body.return_value = None

            with patch(
                "blueprints.dispatch_http.get_temporal_client", return_value=client
            ):
                _ = await dispatch_http(request, mock_context)

            workflow_input = client.start_workflow.call_args.kwargs["arg"]
            assert workflow_input["event"]["original_event"]["method"] == method

    @pytest.mark.asyncio
    async def test_dispatch_http_unified_event_wrapper_structure(
        self,
        mock_request: Mock,
        mock_context: Mock,
        mock_temporal_client: tuple[AsyncMock, Mock],
    ):
        """Test that UnifiedEventWrapper is created with correct structure."""
        client, _ = mock_temporal_client

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            with patch("blueprints.dispatch_http.datetime") as mock_datetime:
                mock_datetime.now.return_value.isoformat.return_value = (
                    "2024-01-01T12:00:00Z"
                )

                _ = await dispatch_http(mock_request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]
        event_wrapper = workflow_input["event"]

        assert event_wrapper["organization_id"] == "org-123"
        assert event_wrapper["source_type"] == SourceType.HTTP_DIRECT.value
        assert (
            event_wrapper["extracted_metadata"]["timestamp"] == "2024-01-01T12:00:00Z"
        )
        assert "original_event" in event_wrapper

    @pytest.mark.asyncio
    async def test_dispatch_http_function_context_creation(
        self,
        mock_request: Mock,
        mock_context: Mock,
        mock_temporal_client: tuple[AsyncMock, Mock],
    ):
        """Test that FunctionContext is created correctly."""
        client, _ = mock_temporal_client

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            _ = await dispatch_http(mock_request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]
        function_context = workflow_input["function_context"]

        assert function_context["invocation_id"] == "test-invocation-123"
        assert function_context["function_name"] == "test-function"
        assert function_context["trigger_type"] == "Http"

    @pytest.mark.asyncio
    async def test_dispatch_http_temporal_client_error(
        self, mock_request: Mock, mock_context: Mock
    ):
        """Test dispatch_http handles Temporal client connection errors."""
        with patch(
            "blueprints.dispatch_http.get_temporal_client",
            side_effect=Exception("Connection failed"),
        ):
            with pytest.raises(Exception, match="Connection failed"):
                await dispatch_http(mock_request, mock_context)

    @pytest.mark.asyncio
    async def test_dispatch_http_workflow_start_error(
        self,
        mock_request: Mock,
        mock_context: Mock,
        mock_temporal_client: tuple[AsyncMock, Mock],
    ):
        """Test dispatch_http handles workflow start errors."""
        client, _ = mock_temporal_client
        client.start_workflow.side_effect = Exception("Workflow start failed")

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            with pytest.raises(Exception, match="Workflow start failed"):
                await dispatch_http(mock_request, mock_context)

    @pytest.mark.asyncio
    async def test_dispatch_http_logging(
        self,
        mock_request: Mock,
        mock_context: Mock,
        mock_temporal_client: tuple[AsyncMock, Mock],
        caplog: pytest.LogCaptureFixture,
    ):
        """Test that proper logging occurs during request processing."""
        client, _ = mock_temporal_client

        with caplog.at_level(logging.INFO):
            with patch(
                "blueprints.dispatch_http.get_temporal_client", return_value=client
            ):
                _ = await dispatch_http(mock_request, mock_context)

        # Verify key log messages are present
        log_messages = [record.message for record in caplog.records]

        # Check for initial request processing log
        assert any("Processing HTTP dispatch request" in msg for msg in log_messages)

        # Check for workflow start log
        assert any(
            "Starting Temporal workflow for HTTP dispatch" in msg
            for msg in log_messages
        )

        # Check for successful completion log
        assert any(
            "Successfully started Temporal workflow" in msg for msg in log_messages
        )

    @pytest.mark.asyncio
    async def test_dispatch_http_error_logging(
        self, mock_request: Mock, mock_context: Mock, caplog: pytest.LogCaptureFixture
    ):
        """Test that errors are properly logged with context."""
        with caplog.at_level(logging.ERROR):
            with patch(
                "blueprints.dispatch_http.get_temporal_client",
                side_effect=Exception("Test error"),
            ):
                with pytest.raises(Exception):
                    await dispatch_http(mock_request, mock_context)

        # Verify error was logged with context
        error_logs = [
            record for record in caplog.records if record.levelno == logging.ERROR
        ]
        assert len(error_logs) > 0

        error_message = error_logs[0].message
        assert "Error processing HTTP dispatch request" in error_message
        assert "org-123" in error_message  # Organization ID
        assert "corr-456" in error_message  # Correlation ID
        assert "POST" in error_message  # HTTP method

    @pytest.mark.asyncio
    async def test_dispatch_http_uuid_generation(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test that UUIDs are generated when not provided."""
        client, _ = mock_temporal_client

        request = Mock(spec=func.HttpRequest)
        request.method = "POST"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {}
        request.route_params = {}
        request.params = {"organizationId": "org-123"}  # No correlationId
        request.get_body.return_value = None

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            _ = await dispatch_http(request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]

        # Verify correlation_id was generated
        correlation_id = workflow_input["correlation_id"]
        assert correlation_id is not None
        assert len(correlation_id) > 0

        # Verify workflow ID was generated
        workflow_id = client.start_workflow.call_args.kwargs["id"]
        assert workflow_id is not None
        assert len(workflow_id) > 0

    @pytest.mark.asyncio
    async def test_dispatch_http_request_body_size_logging(
        self,
        mock_context: Mock,
        mock_temporal_client: tuple[AsyncMock, Mock],
        caplog: pytest.LogCaptureFixture,
    ):
        """Test that request body size is logged correctly."""
        client, workflow_handle = mock_temporal_client

        large_body = b'{"data": "' + b"x" * 1000 + b'"}'
        request = Mock(spec=func.HttpRequest)
        request.method = "POST"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {}
        request.route_params = {}
        request.params = {"organizationId": "org-123"}
        request.get_body.return_value = large_body

        with caplog.at_level(logging.INFO):
            with patch(
                "blueprints.dispatch_http.get_temporal_client", return_value=client
            ):
                _ = await dispatch_http(request, mock_context)

        # Verify content length is logged
        log_messages = [record.message for record in caplog.records]
        assert any(
            f"Content Length: {len(large_body)} bytes" in msg for msg in log_messages
        )

    @pytest.mark.asyncio
    async def test_dispatch_http_headers_and_params_preservation(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test that headers and parameters are preserved in the event."""
        client, _ = mock_temporal_client

        request = Mock(spec=func.HttpRequest)
        request.method = "POST"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {
            "Content-Type": "application/json",
            "Authorization": "Bearer token123",
            "X-Custom-Header": "custom-value",
        }
        request.route_params = {"id": "route-param-value"}
        request.params = {"organizationId": "org-123", "customQuery": "query-value"}
        request.get_body.return_value = None

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            _ = await dispatch_http(request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]
        original_event = workflow_input["event"]["original_event"]

        # Verify headers are preserved
        assert original_event["headers"]["Content-Type"] == "application/json"
        assert original_event["headers"]["Authorization"] == "Bearer token123"
        assert original_event["headers"]["X-Custom-Header"] == "custom-value"

        # Verify route params are preserved
        assert original_event["params"]["id"] == "route-param-value"

        # Verify query params are preserved
        assert original_event["query"]["organizationId"] == "org-123"
        assert original_event["query"]["customQuery"] == "query-value"

    @pytest.mark.asyncio
    async def test_dispatch_http_organization_id_fallback(
        self, mock_context: Mock, mock_temporal_client: tuple[AsyncMock, Mock]
    ):
        """Test organizationId parameter fallback logic."""
        client, _ = mock_temporal_client

        # Test with organizationId parameter
        request = Mock(spec=func.HttpRequest)
        request.method = "GET"
        request.url = "https://test.azurewebsites.net/dispatch"
        request.headers = {}
        request.route_params = {}
        request.params = {"organizationId": "org-from-organizationId"}
        request.get_body.return_value = None

        with patch("blueprints.dispatch_http.get_temporal_client", return_value=client):
            _ = await dispatch_http(request, mock_context)

        workflow_input = client.start_workflow.call_args.kwargs["arg"]
        assert workflow_input["organization_id"] == "org-from-organizationId"
