"""
Azure HTTP Blueprint for Generic Request Dispatch.

This module provides a flexible HTTP trigger that can receive any HTTP request
and convert it into a standardized format for processing via Temporal workflows.
It serves as a universal entry point for external systems to dispatch work
to the platform's workflow processing engine.

Key Features:
- Accepts all HTTP methods (GET, POST, PUT, DELETE, PATCH)
- Extracts and validates organization ID for tenant isolation
- Supports optional correlation ID for request tracking
- Base64 encodes request bodies for safe serialization
- Provides comprehensive logging for debugging and monitoring
- Dispatches to Temporal workflows using standardized event format

Usage:
    POST /dispatch?organizationId=org123&correlationId=req456
    Content-Type: application/json
    
    {
        "data": "payload"
    }
"""

import json
import logging
from base64 import b64encode
from datetime import UTC, datetime
from uuid import uuid4

import azure.functions as func
from temporalio.client import WorkflowHandle

from .clients.temporal_client import TEMPORAL_CLUSTER_TASK_QUEUE, get_temporal_client
from .dto.agent import (
    FunctionContext,
    HttpTriggerEvent,
    PlatformWorkflowInput,
    SourceType,
    UnifiedEventWrapper,
)

dispatch_http_bp = func.Blueprint()

logger = logging.getLogger(__name__)


@dispatch_http_bp.route(
    "dispatch",
    methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    auth_level=func.AuthLevel.ANONYMOUS,
)
async def dispatch_http(
    req: func.HttpRequest, context: func.Context
) -> func.HttpResponse:
    """
    HTTP trigger function that dispatches requests to Temporal workflows.

    This function serves as a generic HTTP endpoint that can receive any HTTP request
    and convert it into a standardized format for processing via Temporal workflows.
    It handles all HTTP methods and extracts relevant metadata for workflow dispatch.

    Query Parameters:
        correlationId (str, optional): Unique identifier for request correlation.
                                      Defaults to a generated UUID if not provided.
        functionName (str, optional): Name of the target function for processing.
                                     Defaults to empty string.
        organizationId (str, required): Organization identifier for tenant isolation.

    Request Processing:
        1. Extracts correlation ID, function name, and organization ID from query parameters
        2. Captures complete HTTP request details (method, URL, headers, body)
        3. Base64 encodes request body if present for safe serialization
        4. Creates a standardized HttpTriggerEvent wrapper
        5. Builds UnifiedEventWrapper with extracted metadata
        6. Dispatches to Temporal workflow for processing

    Args:
        req (func.HttpRequest): Azure Function HTTP request object containing
                               method, URL, headers, parameters, and body
        context (func.Context): Azure Function execution context with invocation
                               details and function metadata

    Returns:
        func.HttpResponse: JSON response containing the Temporal workflow ID
                          for tracking the dispatched request

    Response Format:
        {
            "workflow": {
                "id": "uuid-of-temporal-workflow"
            }
        }

    Raises:
        Exception: Any errors during Temporal client connection or workflow dispatch
                  will be propagated to the Azure Functions runtime

    Example:
        POST /dispatch?organizationId=org123&correlationId=req456&functionName=processEmail
        Content-Type: application/json
        
        {
            "data": "request payload"
        }
        
        Response:
        {
            "workflow": {
                "id": "workflow-uuid-123"
            }
        }
    """
    correlation_id = req.params.get("correlationId", str(uuid4()))
    function_name = req.params.get("functionName", "")
    # TODO: change all references from organization_id to organization_id
    organization_id = req.params.get("organizationId") or req.params.get(
        "organizationId", ""
    )

    # Log incoming request details
    logger.info(
        f"Processing HTTP dispatch request. "
        f"Method: {req.method}, "
        f"URL: {req.url}, "
        f"Organization ID: {organization_id}, "
        f"Correlation ID: {correlation_id}, "
        f"Function Name: {function_name or 'not specified'}, "
        f"Content Length: {len(req.get_body()) if req.get_body() else 0} bytes"
    )

    try:
        timestamp = datetime.now(tz=UTC).isoformat()

        # Process request body with logging
        if req.get_body():
            body_size = len(req.get_body())
            logger.debug(f"Encoding request body of {body_size} bytes to base64")
            body = b64encode(req.get_body()).decode("utf-8")
        else:
            logger.debug("No request body present")
            body = None

        # Create HTTP trigger event
        logger.debug("Creating HttpTriggerEvent wrapper")
        event = HttpTriggerEvent(
            method=req.method,
            url=req.url,
            headers=req.headers,
            params=req.route_params,
            query=req.params,
            body=body,
        )

        # Create function context
        function_context = FunctionContext(
            invocation_id=context.invocation_id,
            function_name=function_name,
            trigger_type="Http",
        )

        # Create unified event wrapper
        logger.debug("Creating UnifiedEventWrapper for HTTP event")
        unified_event_wrapper = UnifiedEventWrapper(
            organization_id=organization_id,
            source_type=SourceType.HTTP_DIRECT,
            original_event=event,
            extracted_metadata=dict(timestamp=timestamp),
        )

        # Create platform workflow input
        platform_workflow_input = PlatformWorkflowInput(
            organization_id=organization_id,
            event=unified_event_wrapper,
            correlation_id=correlation_id,
            function_context=function_context,
        )

        logger.debug("Connecting to Temporal client")
        temporal_client = await get_temporal_client()

        logger.info(
            f"Starting Temporal workflow for HTTP dispatch. "
            f"Organization ID: {organization_id}, "
            f"Correlation ID: {correlation_id}, "
            f"Task Queue: {TEMPORAL_CLUSTER_TASK_QUEUE}"
        )

        workflow_handle: WorkflowHandle = await temporal_client.start_workflow(
            workflow="TriggerWorkflow",
            arg=platform_workflow_input.model_dump(),
            id=str(uuid4()),
            task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
        )

        logger.info(
            f"Successfully started Temporal workflow. "
            f"Workflow ID: {workflow_handle.id}, "
            f"Organization ID: {organization_id}, "
            f"Correlation ID: {correlation_id}"
        )

        response_data = dict(
            workflow=dict(
                id=workflow_handle.id,
            )
        )

        logger.debug(f"Returning HTTP response with workflow ID: {workflow_handle.id}")

        return func.HttpResponse(
            json.dumps(response_data),
            mimetype="application/json",
        )

    except Exception as e:
        logger.error(
            f"Error processing HTTP dispatch request. "
            f"Organization ID: {organization_id}, "
            f"Correlation ID: {correlation_id}, "
            f"Method: {req.method}, "
            f"URL: {req.url}, "
            f"Error: {e}",
            exc_info=True
        )
        raise
