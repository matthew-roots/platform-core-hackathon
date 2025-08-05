from typing import Optional, Union

from pydantic import Field

from .base import ServerlessWorkflowModel


class DurationInline(ServerlessWorkflowModel):
    """Inline definition of a duration"""

    days: Optional[int] = Field(None, description="Number of days, if any")
    hours: Optional[int] = Field(None, description="Number of hours, if any")
    minutes: Optional[int] = Field(None, description="Number of minutes, if any")
    seconds: Optional[int] = Field(None, description="Number of seconds, if any")
    milliseconds: Optional[int] = Field(
        None, description="Number of milliseconds, if any"
    )


Duration = Union[DurationInline, str]  # str should match ISO 8601 pattern
