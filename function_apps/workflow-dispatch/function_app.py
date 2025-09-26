"""
Azure Function App for Roots Platform Trigger Dispatch.

This module sets up the Function App with blueprints and registers
the Trigger Dispatch HTTP trigger function.
"""

import asyncio
import os

import azure.functions as func

from blueprints.clients import dispatched_messages_table_client
from blueprints.dispatch_http import dispatch_http_bp
from blueprints.dispatch_outlook_event_grid import dispatch_outlook_event_grid_bp
from blueprints.health import health_bp

asyncio.create_task(dispatched_messages_table_client.ensure_table_exists())

# Create the Function App
app = func.FunctionApp(http_auth_level=func.AuthLevel.FUNCTION)

app.register_blueprint(dispatch_http_bp)
app.register_blueprint(dispatch_outlook_event_grid_bp)
app.register_blueprint(health_bp)

OUTLOOK_EVENT_HUB_CONNECTION_STRING = os.getenv("OUTLOOK_EVENT_HUB_CONNECTION_STRING")
if OUTLOOK_EVENT_HUB_CONNECTION_STRING:
    from blueprints.dispatch_outlook_event_hub import dispatch_outlook_event_hub_bp

    app.register_blueprint(dispatch_outlook_event_hub_bp)

MSGRAPH_POLLING_SCHEDULE = os.getenv("MSGRAPH_POLLING_SCHEDULE")
if MSGRAPH_POLLING_SCHEDULE:
    from blueprints.cron_msgraph_poller import cron_msgraph_poller_bp

    app.register_blueprint(cron_msgraph_poller_bp)
