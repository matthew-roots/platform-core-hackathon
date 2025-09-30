from collections.abc import Mapping

from pydantic import ValidationError

from .agent import (
    GraphMessageEvent,
    HttpTriggerEvent,
    SourceType,
    StorageSftpEvent,
    TestEvent,
    WorkflowTriggerEvents,
)

SOURCE_TYPES: Mapping[str, str] = {
    TestEvent.__name__: SourceType.HTTP_DIRECT,
    GraphMessageEvent.__name__: SourceType.GRAPH_MESSAGE,
    StorageSftpEvent.__name__: SourceType.STORAGE_BLOB,
    HttpTriggerEvent.__name__: SourceType.HTTP_DIRECT,
}


def resolve_event_model(
    payload: dict[str, any],
) -> tuple[str, WorkflowTriggerEvents]:
    for model in (TestEvent, GraphMessageEvent, StorageSftpEvent, HttpTriggerEvent):
        try:
            resolved = model(**payload)
            return model.__name__, resolved
        except ValidationError:
            continue
    raise ValidationError("Unable to resolve payload to model.")


def resolve_event_source_type(event_model: str) -> str:
    return SOURCE_TYPES[event_model]
