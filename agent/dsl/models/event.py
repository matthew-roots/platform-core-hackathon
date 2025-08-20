from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import Field

from .base import ServerlessWorkflowModel, RuntimeExpression, UriTemplate


# Event Models
class EventProperties(ServerlessWorkflowModel):
    """Event properties description"""

    id: Optional[str] = Field(None, description="The event's unique identifier")
    source: Optional[UriTemplate | RuntimeExpression] = Field(
        None, description="Identifies the context in which an event happened"
    )
    type: Optional[str] = Field(
        None, description="This attribute contains a value describing the type of event"
    )
    time: Optional[str | RuntimeExpression] = Field(
        None, description="When the event occurred"
    )
    subject: Optional[str] = Field(None, description="The subject of the event")
    datacontenttype: Optional[str] = Field(
        None, description="Content type of data value"
    )
    dataschema: Optional[UriTemplate | RuntimeExpression] = Field(
        None, description="The schema describing the event format"
    )
    data: Optional[RuntimeExpression | Any] = Field(
        None, description="The event's payload data"
    )

    class Config:
        extra = "allow"  # Allow additional properties for events


class EventFilterCorrelate(ServerlessWorkflowModel):
    """Event correlation configuration"""

    from_: RuntimeExpression = Field(
        ...,
        alias="from",
        description="A runtime expression used to extract the correlation value from the filtered event",
    )
    expect: Optional[RuntimeExpression] = Field(
        None,
        description="A constant or a runtime expression used to determine whether the extracted correlation value matches expectations",
    )


class EventFilter(ServerlessWorkflowModel):
    """Event filter definition"""

    with_: EventProperties = Field(
        ..., alias="with", description="Event filter criteria"
    )
    correlate: Optional[Dict[str, EventFilterCorrelate]] = Field(
        None, description="Event correlation mapping"
    )


# Event Consumption Strategy Models
class AllEventConsumptionStrategy(ServerlessWorkflowModel):
    """All events consumption strategy"""

    all: List[EventFilter] = Field(
        ..., description="A list containing all the events that must be consumed"
    )


class AnyEventConsumptionStrategy(ServerlessWorkflowModel):
    """Any events consumption strategy"""

    any: List[EventFilter] = Field(
        ..., description="A list containing any of the events to consume"
    )
    until: Optional[str | EventConsumptionStrategy] = Field(
        None, description="Condition or strategy to stop listening"
    )


class OneEventConsumptionStrategy(ServerlessWorkflowModel):
    """One event consumption strategy"""

    one: EventFilter = Field(..., description="The single event to consume")


EventConsumptionStrategy = (
    AllEventConsumptionStrategy
    | AnyEventConsumptionStrategy
    | OneEventConsumptionStrategy
)
