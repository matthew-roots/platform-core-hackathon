"""
Azure Event Grid Blueprint for Microsoft Outlook Events.

This module handles Microsoft Graph message events (emails) received via Azure Event Grid.
It processes the events and dispatches them to the appropriate workflow via Temporal.
"""

import logging
from datetime import UTC, datetime
from uuid import uuid4

import azure.functions as func
from azure.core.messaging import CloudEvent
from pydantic import ValidationError
from temporalio.client import WorkflowHandle

from .clients.temporal_client import TEMPORAL_CLUSTER_TASK_QUEUE, get_temporal_client
from .dto.agent import (
    FunctionContext,
    GraphMessageEvent,
    PlatformWorkflowInput,
    SourceType,
    UnifiedEventWrapper,
)

dispatch_outlook_event_grid_bp = func.Blueprint()

logger = logging.getLogger(__name__)


@dispatch_outlook_event_grid_bp.route(
    route="dispatch_outlook_cloud_event",
    methods=["POST"],
)
async def dispatch_outlook_cloud_event(
    req: func.HttpRequest, context: func.Context
) -> func.HttpResponse:
    """
    HTTP trigger to receive Microsoft Outlook events via Cloud Events.

    This function receives Graph message events (emails) in Cloud Events format
    and dispatches them to the appropriate workflow via Temporal.

    Args:
        req: The HTTP request containing the Cloud Event
        context: Azure Function execution context

    Returns:
        HTTP response indicating success or failure
    """
    try:
        event = CloudEvent.from_dict(req.get_json())
        await _process_outlook_cloud_event(event, context)
        return func.HttpResponse("Event processed successfully.", status_code=200)

    except ValueError as e:
        logger.error(f"Malformed Outlook Cloud Event. " f"Error: {e}")
        logger.error(f"Request content: {req.get_body().decode()}")
        return func.HttpResponse(f"Malformed Outlook Cloud Event: {e}", status_code=400)

    except ValidationError as e:
        logger.error(f"Validation error processing Outlook Cloud Event. " f"Error: {e}")
        return func.HttpResponse(f"Validation error: {e}", status_code=400)

    except Exception as e:
        logger.error(f"Unexpected error processing Outlook Cloud Event. " f"Error: {e}")
        return func.HttpResponse(f"Internal server error: {e}", status_code=500)


@dispatch_outlook_event_grid_bp.event_grid_trigger(
    arg_name="event",
    source="Microsoft.Graph.MessageCreated",
)
async def dispatch_outlook_event_grid_created(
    event: func.EventGridEvent, context: func.Context
) -> None:
    """
    Process Microsoft Outlook message created events from Azure Event Grid.

    This function receives Graph message created events (emails) and dispatches them
    to the appropriate workflow via Temporal.

    Args:
        event: EventGrid event containing Graph message data
        context: Azure Function execution context
    """
    await _process_outlook_event_grid_event(event, context)


@dispatch_outlook_event_grid_bp.event_grid_trigger(
    arg_name="event",
    source="Microsoft.Graph.MessageUpdated",
)
async def dispatch_outlook_event_grid_updated(
    event: func.EventGridEvent, context: func.Context
) -> None:
    """
    Process Microsoft Outlook message updated events from Azure Event Grid.

    This function receives Graph message updated events (emails) and dispatches them
    to the appropriate workflow via Temporal.

    Args:
        event: EventGrid event containing Graph message data
        context: Azure Function execution context
    """
    await _process_outlook_event_grid_event(event, context)


@dispatch_outlook_event_grid_bp.event_grid_trigger(
    arg_name="event",
    source="Microsoft.Graph.MessageDeleted",
)
async def dispatch_outlook_event_grid_deleted(
    event: func.EventGridEvent, context: func.Context
) -> None:
    """
    Process Microsoft Outlook message deleted events from Azure Event Grid.

    This function receives Graph message deleted events (emails) and dispatches them
    to the appropriate workflow via Temporal.

    Args:
        event: EventGrid event containing Graph message data
        context: Azure Function execution context
    """
    await _process_outlook_event_grid_event(event, context)


async def _process_outlook_event_grid_event(
    event: func.EventGridEvent, context: func.Context
) -> None:
    """
    Common processing logic for all Outlook Event Grid events.

    Args:
        event: EventGrid event containing Graph message data
        context: Azure Function execution context
    """
    try:
        logger.info(
            f"Processing Outlook Event Grid event. "
            f"Event ID: {event.id}, "
            f"Event Type: {event.event_type}, "
            f"Subject: {event.subject}"
        )

        # Convert Event Grid event to our GraphMessageEvent format
        event_data = {
            "id": event.id,
            "topic": event.topic or "",
            "subject": event.subject,
            "eventType": event.event_type,
            "eventTime": event.event_time.isoformat()
            if event.event_time
            else datetime.now(tz=UTC).isoformat(),
            "data": event.get_json(),
            "dataVersion": event.data_version or "1.0",
            "metadataVersion": "1",
        }

        # Validate and parse as GraphMessageEvent
        graph_message_event = GraphMessageEvent(**event_data)

        # Extract organization ID from the event data
        organization_id = getattr(
            graph_message_event.data,
            "organization_id",
            getattr(graph_message_event.data, "organizationId", ""),
        )

        # Use existing correlation ID from event data if available
        correlation_id = getattr(
            graph_message_event.data,
            "correlation_id",
            getattr(graph_message_event.data, "correlationId", str(uuid4())),
        )

        # Create unified event wrapper
        timestamp = datetime.now(tz=UTC).isoformat()
        unified_event_wrapper = UnifiedEventWrapper(
            organization_id=organization_id,
            source_type=SourceType.GRAPH_MESSAGE,
            original_event=graph_message_event,
            extracted_metadata={
                "timestamp": timestamp,
                "subject": graph_message_event.data.resource_data.subject,
                "sender": (
                    graph_message_event.data.resource_data.from_recipient.email_address.address
                    if graph_message_event.data.resource_data.from_recipient
                    else None
                ),
                "recipients": [
                    recipient.email_address.address
                    for recipient in (
                        graph_message_event.data.resource_data.to_recipients or []
                    )
                ],
                "has_attachments": graph_message_event.data.resource_data.has_attachments,
                "change_type": graph_message_event.data.change_type,
                "message_id": graph_message_event.data.resource_data.id,
                "event_grid_id": event.id,
                "event_grid_source": event.event_type,
            },
        )

        # Create function context
        function_context = FunctionContext(
            invocation_id=context.invocation_id,
            function_name=context.function_name,
            trigger_type="EventGrid",
        )

        # Create platform workflow input
        platform_workflow_input = PlatformWorkflowInput(
            organization_id=organization_id,
            event=unified_event_wrapper,
            correlation_id=correlation_id,
            function_context=function_context,
        )

        # Get Temporal client and start workflow
        temporal_client = await get_temporal_client()

        workflow_handle: WorkflowHandle = await temporal_client.start_workflow(
            "TriggerWorkflow",
            platform_workflow_input.model_dump(by_alias=True),
            id=f"{uuid4()}",
            task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
        )

        logger.info(
            f"Started workflow for Outlook Event Grid event. "
            f"Workflow ID: {workflow_handle.id}, "
            f"Organization ID: {organization_id}, "
            f"Event Type: {graph_message_event.event_type}, "
            f"Subject: {graph_message_event.data.resource_data.subject}, "
            f"Event Grid ID: {event.id}"
        )

    except ValidationError as e:
        logger.error(
            f"Validation error processing Outlook Event Grid event. "
            f"Event ID: {getattr(event, 'id', 'unknown')}, "
            f"Error: {e}"
        )
        raise

    except Exception as e:
        logger.error(
            f"Unexpected error processing Outlook Event Grid event. "
            f"Event ID: {getattr(event, 'id', 'unknown')}, "
            f"Error: {e}"
        )
        raise


async def _process_outlook_cloud_event(
    event: CloudEvent, context: func.Context
) -> None:
    """
    Process Microsoft Outlook events received as Cloud Events.

    This function receives Graph message events (emails) in Cloud Events format
    and dispatches them to the appropriate workflow via Temporal.

    Args:
        event: The Cloud Event containing Graph message data
        context: Azure Function execution context
    """
    # Convert Cloud Event to EventGridEvent format for reuse of existing logic
    event_grid_event = func.EventGridEvent(
        id=event.id,
        topic=event.source or "",
        subject=event.subject or "",
        event_type=event.type,
        event_time=event.time or datetime.now(tz=UTC),
        data=event.data,
        data_version="1.0",
    )

    await _process_outlook_event_grid_event(event_grid_event, context)
