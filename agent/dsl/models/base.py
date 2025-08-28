from pydantic import BaseModel, ConfigDict


class ServerlessWorkflowModel(BaseModel):
    """Base model for all Serverless Workflow components"""

    model_config = ConfigDict(
        extra="allow",  # Changed from 'forbid' to allow more flexibility
        str_strip_whitespace=True,
        validate_assignment=True,
        populate_by_name=True,
    )


# Base Types - simplified for now, can be enhanced later
RuntimeExpression = str  # Runtime expressions like "${variable}"
UriTemplate = str  # URI templates and URIs
