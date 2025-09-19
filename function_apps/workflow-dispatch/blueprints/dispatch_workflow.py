import json
import logging
from datetime import UTC, datetime
from uuid import uuid4

import azure.functions as func
from pydantic import ValidationError
from temporalio.client import WorkflowHandle

from agent.interfaces import SourceType

from .clients.temporal_client import TEMPORAL_CLUSTER_TASK_QUEUE, get_temporal_client
from .dto.agent import (
    FunctionContext,
    PlatformWorkflowInput,
    RequestParams,
    UnifiedEventWrapper,
)
from .dto.resolver import resolve_event_model, resolve_event_source_type

dispatch_workflow_bp = func.Blueprint()


@dispatch_workflow_bp.route(
    "dispatch_workflow", methods=["POST"], auth_level=func.AuthLevel.ANONYMOUS
)
async def dispatch_workflow(
    req: func.HttpRequest, context: func.Context
) -> func.HttpResponse:
    try:
        params = RequestParams(**req.params)
    except ValidationError as exc:
        logging.error(f"Invalid params received: {exc}")
        return func.HttpResponse(
            json.dumps(
                {
                    "error": "Invalid params received.",
                    "detail": str(exc),
                }
            )
        )

    try:
        payload = req.get_json()
        model_name, event = resolve_event_model(payload)
        logging.debug(f"Received payload: {payload}")

    except (ValidationError, ValueError) as exc:
        logging.error(f"Invalid payload received: {exc}")
        return func.HttpResponse(
            json.dumps({"error": "Invalid payload received.", "detail": str(exc)}),
            status_code=400,
        )

    timestamp = datetime.now(tz=UTC).isoformat()

    function_context = FunctionContext(
        invocation_id=context.invocation_id,
        function_name=params.function_name,
        trigger_type="Http",
    )
    unified_event_wrapper = UnifiedEventWrapper(
        tenant_id=params.tenant_id,
        source_type=SourceType.HTTP_DIRECT,
        original_event=event,
        extracted_metadata=dict(timestamp=timestamp),
    )
    platform_workflow_input = PlatformWorkflowInput(
        tenant_id=params.tenant_id,
        event=unified_event_wrapper,
        correlation_id=params.correlation_id,
        function_context=function_context,
    )

    temporal_client = await get_temporal_client()

    workflow_handle: WorkflowHandle = await temporal_client.start_workflow(
        workflow="TriggerWorkflow",
        arg=platform_workflow_input.model_dump(),
        id=str(uuid4()),
        task_queue=TEMPORAL_CLUSTER_TASK_QUEUE,
    )

    return func.HttpResponse(
        json.dumps(
            dict(
                workflow=dict(
                    # first_execution_id=workflow_handle.first_execution_id, # could not get this until workflow has been picked up by a worker
                    id=workflow_handle.id,
                    # result_run_id=workflow_handle.result_run_id, # could not get this until workflow has completed
                    # run_id=workflow_handle.run_id, # could not get this until workflow has been picked up by a worker
                )
            )
        ),
        mimetype="application/json",
    )
