"""
Azure Function App for Roots Platform Trigger Dispatch.

This module sets up the Function App with blueprints and registers
the Trigger Dispatch HTTP trigger function.
"""

import azure.functions as func

from blueprints.dispatch_workflow import dispatch_workflow_bp
from blueprints.health import health_bp

# Create the Function App
app = func.FunctionApp(http_auth_level=func.AuthLevel.FUNCTION)


app.register_blueprint(dispatch_workflow_bp)
app.register_blueprint(health_bp)
