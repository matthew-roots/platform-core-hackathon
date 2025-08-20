import re
from typing import Any, Dict, Optional

from pydantic import Field, field_validator

from .base import ServerlessWorkflowModel

SEMVER_REGEX_PATTERN = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$"
)
NAME_REGEX_PATTERN = re.compile(r"^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$")


# Document Models
class Document(ServerlessWorkflowModel):
    """Workflow document metadata"""

    dsl: str = Field(..., description="The version of the DSL used by the workflow")
    namespace: str = Field(..., description="The workflow's namespace")
    name: str = Field(..., description="The workflow's name")
    version: str = Field(..., description="The workflow's semantic version")
    title: Optional[str] = Field(None, description="The workflow's title")
    summary: Optional[str] = Field(None, description="The workflow's Markdown summary")
    tags: Optional[Dict[str, Any]] = Field(
        None, description="A key/value mapping of the workflow's tags"
    )
    metadata: Optional[Dict[str, Any]] = Field(
        None, description="Additional information about the workflow"
    )

    @field_validator("dsl", "version")
    @classmethod
    def validate_semantic_version(cls, v):
        if not SEMVER_REGEX_PATTERN.match(v):
            raise ValueError(f"Value must be a valid semantic version: {v}")
        return v

    @field_validator("namespace", "name")
    @classmethod
    def validate_name_pattern(cls, v):
        if not NAME_REGEX_PATTERN.match(v):
            raise ValueError(
                f"Value must match pattern {NAME_REGEX_PATTERN.pattern}: {v}"
            )
        return v
