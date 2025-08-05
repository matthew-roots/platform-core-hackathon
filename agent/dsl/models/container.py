from typing import Dict, Optional, Any

from pydantic import Field, field_validator

from .base import ServerlessWorkflowModel, RuntimeExpression
from .literals import ContainerCleanupPolicy
from .duration import Duration


# Container Models
class ContainerLifetime(ServerlessWorkflowModel):
    """Container lifetime configuration"""

    cleanup: ContainerCleanupPolicy = Field(
        ..., description="The container cleanup policy to use"
    )
    after: Optional[Duration] = Field(
        None, description="The duration after which to cleanup the container"
    )

    @field_validator("after")
    @classmethod
    def validate_after_required_for_eventually(cls, v, info):
        if info.data.get("cleanup") == ContainerCleanupPolicy.EVENTUALLY and v is None:
            raise ValueError('after is required when cleanup policy is "eventually"')
        if (
            info.data.get("cleanup") != ContainerCleanupPolicy.EVENTUALLY
            and v is not None
        ):
            raise ValueError(
                'after should not be provided unless cleanup policy is "eventually"'
            )
        return v


class Container(ServerlessWorkflowModel):
    """Container configuration"""

    image: str = Field(..., description="The name of the container image to run")
    name: Optional[RuntimeExpression] = Field(
        None,
        description="A runtime expression used to give specific name to the container",
    )
    command: Optional[str] = Field(
        None, description="The command, if any, to execute on the container"
    )
    ports: Optional[Dict[str, Any]] = Field(
        None, description="The container's port mappings, if any"
    )
    volumes: Optional[Dict[str, Any]] = Field(
        None, description="The container's volume mappings, if any"
    )
    environment: Optional[Dict[str, Any]] = Field(
        None, description="Environment variables to use when running the container"
    )
    lifetime: Optional[ContainerLifetime] = Field(
        None, description="Container lifetime configuration"
    )
