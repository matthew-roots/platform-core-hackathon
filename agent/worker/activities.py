import asyncio
import base64
import copy
import json
import yaml
from pathlib import Path
from typing import Any, Optional

from temporalio import activity, workflow
from temporalio.exceptions import ApplicationError

with workflow.unsafe.imports_passed_through():
    import aiohttp
    from aiohttp import client_exceptions
    from dsl.classes import State, RuntimeExpressionArg
    from dsl.exceptions import (
        DSLValidationError,
        WorkflowNotFoundError,
    )
    from dsl.models import (
        CallFunction,
        CallHttp,
        CallTask,
        HttpOutput,
        HttpRequest,
        HttpResponse,
        ProcessResult,
        DoTask,
        RunScript,
        RunTask,
        RuntimeExpression,
        ProcessReturnType,
        SetTask,
        Task,
        WaitTask,
        Workflow,
    )
    from utils.custom_functions import load_custom_function
    from utils.schema_validation import validate_schema
    from utils.subprocess_execution import process_wrapper, Pipe, Process
    from utils.runtime_expression import evaluate_runtime_expression
    from mocks.secrets import MockSecretService
    from .client import get_temporal_client


class DSLActivities:
    """
    Activities for the Serverless Workflow v1.0.0 DSL.
    These activities are used to execute tasks defined in the workflow.
    """

    def __init__(self, session: aiohttp.ClientSession):
        self.session = session

    async def _task_run_script(
        self, ref: str, task: RunScript, state: State
    ) -> ProcessResult:
        script = task.run.script
        if script.language != "python":
            raise NotImplementedError(
                f"RunTask with script language {script.language} is not implemented yet."
            )

        # Prepare the working state and environment for the script execution
        working_state = copy.deepcopy(script.arguments) if script.arguments else {}
        working_environment = (
            copy.deepcopy(script.environment) if script.environment else {}
        )

        # Resolve runtime expressions
        for target in (working_state, working_environment):
            for key, value in target.items():
                if isinstance(value, RuntimeExpression):
                    target[key] = evaluate_runtime_expression(value, state.variables)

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

    async def _task_call_http(self, ref: str, task: CallHttp, state: State):
        """Performs an HTTP call based on the provided task."""
        method = evaluate_runtime_expression(task.with_.method, state.variables)
        url = evaluate_runtime_expression(task.with_.endpoint, state.variables)
        headers = task.with_.headers
        if headers:
            for key, value in headers.items():
                headers[key] = evaluate_runtime_expression(value, state.variables)
        payload = task.with_.body
        if payload:
            if isinstance(payload, dict):
                for key, value in payload.items():
                    payload[key] = evaluate_runtime_expression(value, state.variables)
            elif isinstance(payload, RuntimeExpression):
                payload = evaluate_runtime_expression(payload, state.variables)
        params = task.with_.query
        if params:
            for key, value in params.items():
                params[key] = evaluate_runtime_expression(value, state.variables)
        output = task.with_.output or HttpOutput.CONTENT
        async with self.session.request(
            method=method,
            url=url,
            headers=headers,
            data=payload,
            params=params,
        ) as response:
            try:
                response.raise_for_status()  # Raise an error for bad response
            except client_exceptions.ClientResponseError as e:
                if 400 <= response.status < 500:
                    raise ApplicationError(
                        message=str(e),
                        non_retryable=True,
                    )
                raise

            content = await response.read()

        b64content = base64.b64encode(content).decode("utf-8")
        http_request = HttpRequest(
            method=method,
            uri=url,
            headers=headers,
        )
        if "application/json" in response.headers.get("Content-Type", "").lower():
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

    async def _task_call_function(self, ref: str, task: CallFunction, state: State):
        custom_function = await load_custom_function(task)
        this_task = RunTask(
            run=custom_function.run,
            input=custom_function.input,
            output=custom_function.output,
        )

        # handle call parameters
        raw_input = {}
        for key, value in task.with_.items():
            raw_input |= {key: evaluate_runtime_expression(value, state.variables)}

        this_state = State(variables=raw_input)

        # Pre-task actions
        await self.handle_task_import(ref, this_task, this_state)
        await self.handle_task_input(ref, this_task, this_state)

        result = await self._task_run(ref, this_task, this_state)
        # flush raw_input
        this_state.clear_raw_values()
        if result is None or isinstance(result, dict):
            this_state.raw_output = result or {}

        # Post-task actions
        await self.handle_task_output(ref, this_task, this_state, result)

        return this_state.output

    async def _task_call(self, ref: str, task: CallTask, state: State):
        if isinstance(task, CallHttp):
            return await self._task_call_http(ref, task, state)

        raise NotImplementedError(f"CallTask for {task.call} is not implemented yet.")

    async def _task_do(self, ref: str, task: DoTask, state: State):
        # place holder to log DoTask in workflow
        pass

    async def _task_run(self, ref: str, task: RunTask, state: State):
        output = None
        if task.run.container:
            raise NotImplementedError("RunTask with container is not implemented yet.")
        elif task.run.shell:
            raise NotImplementedError("RunTask with shell is not implemented yet.")
        elif task.run.script:
            result = await self._task_run_script(ref, task, state)

            result_map = {
                ProcessReturnType.CODE: result.code,
                ProcessReturnType.STDOUT: result.stdout,
                ProcessReturnType.STDERR: result.stderr,
                ProcessReturnType.ALL: result.model_dump(by_alias=True),
                ProcessReturnType.NONE: None,
            }
            output = result_map.get(task.run.return_)
            activity.logger.info(f"Script executed with {output}")

        elif task.run.workflow:
            raise NotImplementedError("RunTask with shell is not implemented yet.")

        return output

    async def _task_wait(self, ref: str, task: WaitTask, state: State) -> None:
        duration = task.wait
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

    async def _task_set(self, ref: str, task: SetTask, state: State) -> None:
        """
        A task used to set data.
        https://github.com/serverlessworkflow/specification/blob/main/dsl-reference.md#set
        """
        # TODO: resolve expressions with greater depth
        raw_output = {}
        for key, value in task.set.items():
            if isinstance(value, RuntimeExpression):
                jq_result = evaluate_runtime_expression(value, state.variables)
                raw_output[key] = jq_result
            elif isinstance(value, dict):
                resolved_value = {
                    k: evaluate_runtime_expression(v, state.variables)
                    if isinstance(v, RuntimeExpression)
                    else v
                    for k, v in value.items()
                }
                raw_output[key] = resolved_value
            elif isinstance(value, list):
                resolved_value = [
                    evaluate_runtime_expression(item, state.variables)
                    if isinstance(item, RuntimeExpression)
                    else item
                    for item in value
                ]
                raw_output[key] = resolved_value
            else:
                raw_output[key] = value
        return raw_output

    async def handle_task_condition(self, ref: str, task: Task, state: State) -> None:
        """
        Evaluated on Transformed task input and handles the condition of a task.
        [raw input] -> [task.if]
        """
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.CONTEXT,
            RuntimeExpressionArg.INPUT,
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.TASK,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
        }
        pass

    async def handle_task_import(self, ref: str, task: Task, state: State) -> None:
        """Handles the import of a task.
        [raw input] -> [input.schema] -> [validated input]
        """
        if not task.input:
            return
        try:
            # validate raw_input against task.input.schema_
            validate_schema(state.raw_input, task.input.schema_)
        except Exception as e:
            activity.logger.error(f"Task input schema validation failed for {ref}: {e}")
            raise DSLValidationError(str(e))

    async def handle_task_input(self, ref: str, task: Task, state: State) -> None:
        """
        Evaluated on Raw task input (i.e. transformed workflow input for the
        first task, transformed output from previous task otherwise) and
        produces Transformed task input.

        Handles the input of a task.
        [validated input] -> [input.from_] -> [$input]
                                          -> [task def]
        """
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.CONTEXT,
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.TASK,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
        }
        if task.input is None:
            activity.logger.warning(
                "No input defined to handle for task, defaulting to identity expression."
            )
            state.input = state.raw_input
            return
        input_from = task.input.from_
        if input_from is None:
            activity.logger.warning(
                "No input definition provided, defaulting to identity expression."
            )
            state.input = state.raw_input
            return

        if isinstance(input_from, dict):
            _input = {}
            for input_key, input_value in input_from.items():
                jq_result = (
                    evaluate_runtime_expression(input_value, state.variables)
                    if isinstance(input_value, RuntimeExpression)
                    else input_value
                )
                _input[input_key] = jq_result
            state.input = _input

        elif isinstance(input_from, RuntimeExpression):
            jq_result = evaluate_runtime_expression(input_from, state.variables)
            state.input = jq_result

    async def handle_task_output(
        self, ref: str, task: Task, state: State, result: Optional[Any] = None
    ) -> None:
        """
        Evaluated on Raw task output and produces Transformed task output.
        Handles the output of a task.
        [raw output] -> [output.as] -> [$output]
                                    -> [output.schema]
                                    -> [next task: raw input]
        """
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.CONTEXT,
            RuntimeExpressionArg.INPUT,
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.TASK,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
            RuntimeExpressionArg.AUTHORIZATION,
        }
        if result is None or task.output is None:
            activity.logger.warning(
                "No result or output defined to handle for task, defaulting to identity expression."
            )
            state.output = state.raw_output
            return

        output_as = task.output.as_
        if output_as is None:
            activity.logger.warning(
                "No output definition provided, defaulting to identity expression."
            )
            state.output = state.raw_output
            return

        output_state = State(
            variables=(state.variables | result) if isinstance(result, dict) else result
        )

        if isinstance(output_as, dict):
            output = {}
            for output_key, output_value in output_as.items():
                jq_result = (
                    evaluate_runtime_expression(output_value, output_state.variables)
                    if isinstance(output_value, RuntimeExpression)
                    else output_value
                )
                output[output_key] = jq_result
            state.output = output or state.output

        elif isinstance(output_as, RuntimeExpression):
            jq_result = evaluate_runtime_expression(output_as, output_state.variables)
            state.output = jq_result or state.output

        # validate $output against task.output.schema_
        validate_schema(state.output, task.output.schema_)

    async def handle_task_export(
        self, ref: str, task: Task, state: State, result: Optional[Any] = None
    ) -> None:
        """
        Evaluated on Transformed task output and produces $context.
        Handles the export of a task's output to the workflow context.
        [output.schema] -> [export.as] -> [$context]
                                       -> [export.schema]
        """
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.CONTEXT,
            RuntimeExpressionArg.INPUT,
            RuntimeExpressionArg.OUTPUT,
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.TASK,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
            RuntimeExpressionArg.AUTHORIZATION,
        }
        if not task.export:
            return

        export_as = task.export.as_
        if export_as is None:
            activity.logger.warning(
                "No export definition provided, skipping export handling."
            )
            return

        output_state = State(
            variables=(state.variables | state.output)
            if isinstance(state.output, dict)
            else state.output
        )

        if isinstance(export_as, dict):
            output = {}
            for output_key, output_value in export_as.items():
                jq_result = evaluate_runtime_expression(
                    output_value, output_state.variables
                )
                output[output_key] = jq_result
            state.context |= output

        elif isinstance(export_as, RuntimeExpression):
            jq_result = evaluate_runtime_expression(export_as, output_state.variables)
            state.context = jq_result or state.context

        try:
            # validate $context against task.export.schema_
            validate_schema(state.context, task.export.schema_)
        except Exception as e:
            activity.logger.error(
                f"Task output schema validation failed for {ref}: {e}"
            )
            raise DSLValidationError(str(e))

    @activity.defn
    async def task(self, ref: str, task: Task, state: State) -> State:
        """
        Evaluated on Transformed task input
        """
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.CONTEXT,
            RuntimeExpressionArg.INPUT,
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.TASK,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
            RuntimeExpressionArg.AUTHORIZATION,
        }
        function_map = {
            CallTask: self._task_call,
            CallHttp: self._task_call_http,
            CallFunction: self._task_call_function,
            DoTask: self._task_do,
            RunTask: self._task_run,
            WaitTask: self._task_wait,
            SetTask: self._task_set,
        }
        function = function_map.get(type(task))
        if function is None:
            raise NotImplementedError(
                f"Task of type {type(task)} is not implemented yet."
            )

        # Resolve secrets
        secret_service = MockSecretService()
        original_secrets = copy.deepcopy(state.secrets)
        for key, value in original_secrets.items():
            resolved_secret = secret_service.get_secret(value)
            state.secrets[key] = resolved_secret

        try:
            # Pre-task actions
            await self.handle_task_import(ref, task, state)
            await self.handle_task_input(ref, task, state)
            await self.handle_task_condition(ref, task, state)

            # Perform task action
            result = await function(ref, task, state)

            # flush raw_input
            state.clear_raw_values()
            if result is None or isinstance(result, dict):
                state.raw_output = result or {}

            # Post-task actions
            await self.handle_task_output(ref, task, state, result)
            await self.handle_task_export(ref, task, state, result)

            # flush raw_output
            state.clear_raw_values()

        except DSLValidationError as e:
            raise ApplicationError(message=str(e), non_retryable=True)

        # Restore secrets
        state.secrets = original_secrets

        return state

    @activity.defn
    async def runtime_expression(self, ref: str, expression: str, state: State) -> Any:
        """Evaluates a runtime expression using jq."""
        result = evaluate_runtime_expression(expression, state.variables)
        return result

    @activity.defn
    async def get_child_workflow(
        self, ref: str, task: RunTask, state: State
    ) -> Workflow:
        workflow = task.run.workflow
        try:
            yaml_content = Path(f"tests/data/{workflow.name}.yaml").read_text()
        except Exception:
            wf = workflow.model_dump(exclude={"input"})
            activity.logger.error(f"Unable to load workflow: {wf}")
            raise WorkflowNotFoundError(
                namespace=workflow.namespace,
                workflow=workflow.name,
                version=workflow.version,
            )
        child_workflow_json = yaml.safe_load(yaml_content)
        child_workflow = Workflow.model_validate(child_workflow_json)

        return child_workflow

    @activity.defn
    async def query_child_workflow(self, child_workflow_id: str, query: str) -> Any:
        client = await get_temporal_client()
        child_workflow_handle = client.get_workflow_handle(
            workflow_id=child_workflow_id
        )
        return await child_workflow_handle.query(query)
