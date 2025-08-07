import asyncio
import base64
import copy
import json
from typing import Any

from temporalio import activity, workflow

with workflow.unsafe.imports_passed_through():
    import aiohttp
    from agent.dsl.classes import State
    from agent.dsl.models import (
        CallHttp,
        HttpOutput,
        HttpRequest,
        HttpResponse,
        Script,
        ProcessResult,
        Duration,
    )
    from agent.utils.runtime_expression import evaluate_runtime_expression
    from agent.utils.subprocess_execution import process_wrapper, Pipe, Process


@activity.defn
async def http_call_activity(task: CallHttp, state: State):
    """Performs an HTTP call based on the provided task."""
    method = task.with_.method
    url = task.with_.endpoint
    headers = task.with_.headers
    payload = task.with_.body
    params = task.with_.query
    output = task.with_.output or HttpOutput.CONTENT
    async with aiohttp.ClientSession() as session:
        async with session.request(
            method=method,
            url=url,
            headers=headers,
            json=payload,
            params=params,
        ) as response:
            response.raise_for_status()  # Raise an error for bad response
            content = await response.read()

    b64content = base64.b64encode(content).decode("utf-8")
    http_request = HttpRequest(
        method=method,
        uri=url,
        headers=headers,
    )
    if response.headers.get("Content-Type", "").lower() == "application/json":
        try:
            decoded_content = content.decode("utf-8")
            content = json.loads(decoded_content)  # Parse JSON content
        except json.JSONDecodeError:
            pass
    http_response = HttpResponse(
        request=http_request,
        status_code=response.status,
        headers=response.headers,
        content=content,
    )
    if output == HttpOutput.RAW:
        output_response = b64content
    elif output == HttpOutput.RESPONSE:
        output_response = http_response.model_dump(by_alias=True)
    elif output == HttpOutput.CONTENT:
        output_response = content
    return output_response


@activity.defn
async def run_script_activity(script: Script) -> ProcessResult:
    if script.language != "python":
        raise NotImplementedError(
            f"RunTask with script language {script.language} is not implemented yet."
        )

    # Prepare the working state and environment for the script execution
    working_state = copy.deepcopy(script.arguments) if script.arguments else {}
    working_environment = (
        copy.deepcopy(script.environment) if script.environment else {}
    )

    # Create a pipe for communication between processes
    rx, tx = Pipe()

    # Create and start the subprocess
    process = Process(
        target=process_wrapper,
        args=(tx, script.code, working_state, working_environment),
    )
    process.start()

    # Wait for the subprocess to finish and receive the result
    try:
        pipe_data = await asyncio.to_thread(rx.recv)
        code, stdout, stderr = pipe_data
        return ProcessResult(code=code, stdout=stdout, stderr=stderr)

    finally:
        rx.close()
        tx.close()
        if process.is_alive():
            process.kill()
            process.join()


@activity.defn
async def evaluate_runtime_expression_activity(expression: str, state: State) -> Any:
    """Evaluates a runtime expression using jq."""
    context = state.variables
    result = evaluate_runtime_expression(expression, context)
    return result


@activity.defn
async def wait_activity(duration: Duration) -> None:
    if isinstance(duration, str):
        raise NotImplementedError(
            "Duration with ISO 8601 format is not implemented yet."
        )
    # compute the total delay in seconds
    delay = (
        (duration.milliseconds if duration.milliseconds else 0) / 1000  # ms
        + (duration.seconds if duration.seconds else 0)  # seconds
        + (duration.minutes if duration.minutes else 0) * 60  # minutes
        + (duration.hours if duration.hours else 0) * 3600  # hours
        + (duration.days if duration.days else 0) * 86400  # days
    )
    await asyncio.sleep(delay)


dsl_activities = [
    http_call_activity,
    run_script_activity,
    evaluate_runtime_expression_activity,
    wait_activity,
]
