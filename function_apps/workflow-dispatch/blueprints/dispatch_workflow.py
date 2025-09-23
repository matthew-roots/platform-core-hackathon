import json
from base64 import b64encode
from datetime import UTC, datetime
from uuid import uuid4

import azure.functions as func
from temporalio.client import WorkflowHandle

from .clients.temporal_client import TEMPORAL_CLUSTER_TASK_QUEUE, get_temporal_client
from .dto.agent import (
    FunctionContext,
    HttpTriggerEvent,
    PlatformWorkflowInput,
    SourceType,
    UnifiedEventWrapper,
)

dispatch_workflow_bp = func.Blueprint()


@dispatch_workflow_bp.route(
    "dispatch_workflow",
    methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    auth_level=func.AuthLevel.ANONYMOUS,
)
async def dispatch_workflow(
    req: func.HttpRequest, context: func.Context
) -> func.HttpResponse:
    correlation_id = req.params.get("correlationId", str(uuid4()))
    function_name = req.params.get("functionName", "")
    # TODO: change all references from organization_id to organization_id
    organization_id = req.params.get("organizationId") or req.params.get(
        "organizationId", ""
    )

    timestamp = datetime.now(tz=UTC).isoformat()

    if req.get_body():
        body = b64encode(req.get_body()).decode("utf-8")
    else:
        body = None

    event = HttpTriggerEvent(
        method=req.method,
        url=req.url,
        headers=req.headers,
        params=req.route_params,
        query=req.params,
        body=body,
    )

    function_context = FunctionContext(
        invocation_id=context.invocation_id,
        function_name=function_name,
        trigger_type="Http",
    )
    unified_event_wrapper = UnifiedEventWrapper(
        organization_id=organization_id,
        source_type=SourceType.HTTP_DIRECT,
        original_event=event,
        extracted_metadata=dict(timestamp=timestamp),
    )
    platform_workflow_input = PlatformWorkflowInput(
        organization_id=organization_id,
        event=unified_event_wrapper,
        correlation_id=correlation_id,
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
                    id=workflow_handle.id,
                )
            )
        ),
        mimetype="application/json",
    )
