"""
Azure Event Hub Blueprint for Microsoft Outlook Events.

This module handles Microsoft Graph message events (emails) received via Azure Event Hub.
It processes the events and dispatches them to the appropriate workflow via Temporal.
"""

import json
import logging
import os
from datetime import UTC, datetime
from uuid import uuid4

import azure.functions as func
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

dispatch_outlook_event_hub_bp = func.Blueprint()

logger = logging.getLogger(__name__)

OUTLOOK_EVENT_HUB_CONNECTION_STRING = os.getenv("OUTLOOK_EVENT_HUB_CONNECTION_STRING")
OUTLOOK_EVENT_HUB_NAME = os.getenv("OUTLOOK_EVENT_HUB_NAME", "outlook-events")


@dispatch_outlook_event_hub_bp.event_hub_message_trigger(
    arg_name="events",
    event_hub_name=OUTLOOK_EVENT_HUB_NAME,
    connection=OUTLOOK_EVENT_HUB_CONNECTION_STRING,
)
async def dispatch_outlook_event_hub_events(
    events: list[func.EventHubEvent], context: func.Context
) -> None:
    """
    Process Microsoft Outlook events from Azure Event Hub.

    This function receives Graph message events (emails) and dispatches them
    to the appropriate workflow via Temporal.

    Args:
        events: List of EventHub events containing Graph message data
        context: Azure Function execution context
    """
    logger.info(f"Processing {len(events)} Outlook events")

    for event in events:
        try:
            # Parse the Event Hub event body
            event_data = json.loads(event.get_body().decode("utf-8"))

            # Validate and parse as GraphMessageEvent
            graph_message_event = GraphMessageEvent(**event_data)

            # Extract tenant ID from the event
            organization_id = getattr(
                graph_message_event.data,
                "organization_id",
                getattr(graph_message_event.data, "organizationId", ""),
            )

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
                id=f"outlook-trigger-{correlation_id}",
                task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
            )

            logger.info(
                f"Started workflow for Outlook event. "
                f"Workflow ID: {workflow_handle.id}, "
                f"Organization ID: {organization_id}, "
                f"Event Type: {graph_message_event.event_type}, "
                f"Subject: {graph_message_event.data.resource_data.subject}"
            )

        except ValidationError as e:
            logger.error(f"Validation error processing Outlook event. Error: {e}")
            # Continue processing other events even if one fails
            continue

        except Exception as e:
            logger.error(f"Unexpected error processing Outlook event. Error: {e}")
            # Continue processing other events even if one fails
            continue
