from typing import Dict, Any, Optional

from pydantic import Field

from .base import ServerlessWorkflowModel


# Subflow Models
class SubflowConfiguration(ServerlessWorkflowModel):
    """Subflow configuration"""

    namespace: str = Field(
        ..., description="The namespace the workflow to run belongs to"
    )
    name: str = Field(..., description="The name of the workflow to run")
    version: str = Field("latest", description="The version of the workflow to run")
    input: Optional[Dict[str, Any]] = Field(
        None, description="The data to pass as input to the workflow to execute"
    )
