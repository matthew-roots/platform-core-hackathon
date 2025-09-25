import logging
import os
from datetime import datetime
from uuid import uuid4
import azure.functions as func
from azure.core.exceptions import ResourceNotFoundError
from azure_functions_worker.bindings.context import Context  # noqa: F401
from msgraph.generated.models.message import Message

from blueprints.clients import dispatched_messages_table_client, outlook_msgraph_client
from blueprints.dispatch_outlook_event_grid import dispatch_outlook_event_grid_created


logger = logging.getLogger(__name__)
# Create the blueprint
cron_msgraph_poller_bp = func.Blueprint()

MSGRAPH_TENANT_ID = os.getenv("MSGRAPH_TENANT_ID")
MSGRAPH_USER_ID = os.getenv("MSGRAPH_USER_ID")


@cron_msgraph_poller_bp.timer_trigger(
    schedule="0 */2 * * * *",  # Runs every 2 minutes
    arg_name="timer_info",
    run_on_startup=False,
    use_monitor=True,
)
async def cron_msgraph_poller(
    timer_info: func.TimerRequest, context: func.Context
) -> None:
    current_time = datetime.now()
    formatted_time = current_time.strftime("%Y-%m-%d %H:%M:%S")

    # Log the current date and time
    logger.info(f"Cron job executed at: {formatted_time}")

    # Additional context about the timer execution
    if timer_info.past_due:
        logger.warning(f"Timer execution was past due at {formatted_time}")

    dispatched_messages_client = (
        dispatched_messages_table_client.get_client()
    )  # Ensure the table client is initialized
    for message in await outlook_msgraph_client.get_inbox_messages(MSGRAPH_USER_ID):
        logger.info(
            f"Processing message ID: {message.id}, Subject: {message.subject}, Is Read: {message.is_read}"
        )
        if not message.is_read:
            # Check if the message has already been dispatched
            row_key = f"{MSGRAPH_USER_ID}:{message.id}"
            existing_entity = None
            try:
                existing_entity = await dispatched_messages_client.get_entity(
                    partition_key=MSGRAPH_TENANT_ID, row_key=row_key
                )
            except ResourceNotFoundError:
                pass  # Entity does not exist, which is expected for new messages

            if existing_entity:
                logger.info(
                    f"Message ID: {message.id} has already been dispatched. Skipping."
                )
                continue

            event_grid_event = create_event_grid_event(message)
            event_grid_context = Context(
                "dispatch_outlook_event_grid_created",
                context.function_directory,
                uuid4().hex,
                context.thread_local_storage,
                context.trace_context,
                context.retry_context,
            )
            await dispatch_outlook_event_grid_created(
                event_grid_event, event_grid_context
            )

            # Add an entry to the dispatchedMessages table
            entity = {
                "PartitionKey": MSGRAPH_TENANT_ID,
                "RowKey": row_key,
                "MessageId": message.id,
            }
            await dispatched_messages_table_client.get_client().create_entity(
                entity=entity
            )
            logger.info(
                f"Dispatched and logged message ID: {message.id} to table storage."
            )
        else:
            logger.debug(f"Message ID: {message.id} is already read. No action taken.")

    logger.info(f"Next timer schedule: {timer_info.schedule_status}")


def create_event_grid_event(message: Message) -> func.EventGridEvent:
    """
    Create an EventGridEvent from a Microsoft Graph Message.

    Args:
        message: Microsoft Graph Message object

    Returns:
        func.EventGridEvent: Properly formatted EventGrid event
    """
    from uuid import uuid4
    from datetime import UTC, datetime

    # Create the event ID
    event_id = str(uuid4())

    # Create the subject (Users/{user-id}/Messages/{message-id})
    subject = f"Users/{MSGRAPH_USER_ID}/Messages/{message.id}"

    # Create the topic (organizations/{tenant-id}/applications/{app-id})
    topic = f"/organizations/{MSGRAPH_TENANT_ID}/applications/msgraph-poller"

    # Get current time for event time
    event_time = datetime.now(tz=UTC)

    # Create the data payload matching the expected GraphMessageData structure
    event_data = {
        "@odata.type": "#Microsoft.OutlookServices.Notification",
        "Id": message.id,
        "SubscriptionExpirationDateTime": datetime.now(tz=UTC).isoformat(),
        "ChangeType": "created",
        "subscriptionId": "msgraph-poller-subscription",
        "resource": subject,
        "clientState": None,
        "organizationId": MSGRAPH_TENANT_ID,
        "resourceData": {
            "Id": message.id,
            "@odata.etag": getattr(message, "odata_etag", f'W/"{message.id}"'),
            "@odata.id": f"Users/{MSGRAPH_USER_ID}/Messages/{message.id}",
            "@odata.type": "#Microsoft.OutlookServices.Message",
            "Subject": message.subject,
            "BodyPreview": getattr(message, "body_preview", None),
            "From": {
                "EmailAddress": {
                    "Name": message.from_.email_address.name
                    if message.from_ and message.from_.email_address
                    else "Unknown",
                    "Address": message.from_.email_address.address
                    if message.from_ and message.from_.email_address
                    else "unknown@unknown.com",
                }
            }
            if message.from_
            else None,
            "ToRecipients": [
                {
                    "EmailAddress": {
                        "Name": recipient.email_address.name
                        if recipient.email_address
                        else "Unknown",
                        "Address": recipient.email_address.address
                        if recipient.email_address
                        else "unknown@unknown.com",
                    }
                }
                for recipient in (message.to_recipients or [])
            ],
            "ReceivedDateTime": message.received_date_time.isoformat()
            if message.received_date_time
            else None,
            "HasAttachments": message.has_attachments or False,
        },
    }

    # Create the EventGridEvent
    event_grid_event = func.EventGridEvent(
        id=event_id,
        topic=topic,
        data=event_data,
        subject=subject,
        event_type="Microsoft.Graph.MessageCreated",
        event_time=event_time,
        data_version="1.0",
    )

    logger.info(
        f"Created EventGrid event for message ID: {message.id}, Subject: {message.subject}"
    )
    return event_grid_event
