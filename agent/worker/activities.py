import asyncio
import base64
import copy
import json
import os
import yaml
from http import HTTPMethod
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urljoin
from uuid import UUID

from temporalio import activity, workflow
from temporalio.client import Client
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
        CallAsyncAPI,
        CallFunction,
        CallGrpc,
        CallHttp,
        CallOpenApi,
        DoTask,
        EmitTask,
        ForkTask,
        ForTask,
        HttpOutput,
        HttpRequest,
        HttpResponse,
        ListenTask,
        ProcessResult,
        ProcessReturnType,
        RaiseTask,
        RunScript,
        RunTask,
        RuntimeExpression,
        SetTask,
        SwitchTask,
        Task,
        TryTask,
        WaitTask,
        Workflow,
    )
    from utils.custom_functions import load_custom_function
    from utils.io_transformations import resolve_task_parameters
    from utils.subprocess_execution import process_wrapper, Pipe, Process
    from utils.runtime_expression import evaluate_runtime_expression
    from utils.task_handlers import (
        handle_task_import,
        handle_task_input,
        handle_task_condition,
        handle_task_output,
        handle_task_export,
    )


class DSLActivities:
    """
    Activities for the Serverless Workflow v1.0.0 DSL.
    These activities are used to execute tasks defined in the workflow.
    """

    def __init__(self, client: Client, session: aiohttp.ClientSession):
        self.session = session
        self.logger = activity.logger
        self.client = client

    def __get_task_callable(self, task: Task) -> Callable:
        function_map = {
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
        return function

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
        if headers and (
            "application/json"
            in headers.get("Content-Type", headers.get("content-type", "")).lower()
        ):
            payload = json.dumps(payload)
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
        http_response.model_dump()
        if output == HttpOutput.RAW:
            output_response = b64content
        elif output == HttpOutput.RESPONSE:
            output_response = http_response.model_dump(by_alias=True, mode="json")
        elif output == HttpOutput.CONTENT:
            output_response = content
        return output_response

    async def _task_call_function(self, ref: str, task: CallFunction, state: State):
        custom_function = await load_custom_function(task)

        function = self.__get_task_callable(custom_function)

        # handle call parameters
        raw_input = resolve_task_parameters(task.with_, state.variables)

        this_state = State(variables=raw_input)

        # Pre-task actions
        handle_task_import(ref, custom_function, this_state, self.logger)
        handle_task_input(ref, custom_function, this_state, self.logger)

        result = await function(ref, custom_function, this_state)

        # flush raw_input
        this_state.clear_raw_values()
        if result is None or isinstance(result, dict):
            this_state.raw_output = result or {}

        # Post-task actions
        handle_task_output(ref, custom_function, this_state, result, self.logger)

        return this_state.output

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
        return resolve_task_parameters(task.set, state.variables)

    def _reconstruct_task(self, task_data: dict) -> Task:
        """
        Reconstruct a Task model from a dictionary.
        Determines the correct Task subclass based on the dictionary content.
        """
        # Check for each task type by its unique field
        if "do" in task_data:
            return DoTask(**task_data)
        elif "set" in task_data:
            return SetTask(**task_data)
        elif "call" in task_data:
            # Handle call task types
            call_data = task_data["call"]
            if "http" in call_data:
                return CallHttp(**task_data)
            elif "grpc" in call_data:
                return CallGrpc(**task_data)
            elif "asyncapi" in call_data:
                return CallAsyncAPI(**task_data)
            elif "openapi" in call_data:
                return CallOpenApi(**task_data)
            elif "function" in call_data:
                return CallFunction(**task_data)
            else:
                # Generic call task fallback
                return CallHttp(**task_data)
        elif "run" in task_data:
            return RunTask(**task_data)
        elif "switch" in task_data:
            return SwitchTask(**task_data)
        elif "for" in task_data:
            return ForTask(**task_data)
        elif "fork" in task_data:
            return ForkTask(**task_data)
        elif "emit" in task_data:
            return EmitTask(**task_data)
        elif "listen" in task_data:
            return ListenTask(**task_data)
        elif "raise" in task_data:
            return RaiseTask(**task_data)
        elif "try" in task_data:
            return TryTask(**task_data)
        elif "wait" in task_data:
            return WaitTask(**task_data)
        else:
            # If we can't determine the type, try to create a generic Task
            # This shouldn't happen in normal flow but provides a fallback
            self.logger.warning(f"Unknown task type for data: {task_data.keys()}")
            return Task(**task_data)

    @activity.defn
    async def task(self, ref: str, task: Task, state: State) -> State:
        """
        Evaluated on Transformed task input
        """
        # Handle Temporal serialization - reconstruct models if they arrive as dicts
        if isinstance(task, dict):
            task = self._reconstruct_task(task)

        if isinstance(state, dict):
            state = State(**state)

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
        run_task = handle_task_condition(ref, task, state, self.logger)

        if not run_task:
            self.logger.info(
                f"Skipping task {ref} due to condition evaluating to False."
            )
            # The task is considered skipped if not run, and the raw task input becomes the task's output.
            # https://github.com/serverlessworkflow/specification/blob/main/dsl-reference.md#properties-1
            state.output = state.raw_input
            state.clear_raw_values()
            return state

        function = self.__get_task_callable(task)

        # Resolve secrets
        # Use EncoreActivities as normal python class, not temporal activity
        # which is fine since it is a single http call, and you can't call an activity inside another
        # if there are any request failures, the calling DSLActivities.task activity will be retried
        original_secrets = copy.deepcopy(state.secrets)
        if state.secrets:
            async with aiohttp.ClientSession() as session:
                encore = EncoreActivities(session)
                resolved_secrets = await encore.secrets_resolve_variables()
            for key, _ in original_secrets.items():
                state.secrets[key] = resolved_secrets.get(key)

        try:
            # Pre-task actions
            handle_task_import(ref, task, state, self.logger)
            handle_task_input(ref, task, state, self.logger)

            # Perform task action
            result = await function(ref, task, state)

            # flush raw_input
            state.clear_raw_values()
            if result is None or isinstance(result, dict):
                state.raw_output = result or {}

            # Post-task actions
            handle_task_output(ref, task, state, result, self.logger)
            handle_task_export(ref, task, state, result, self.logger)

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
        # Handle Temporal serialization - reconstruct State if it arrives as dict
        if isinstance(state, dict):
            state = State(**state)

        result = evaluate_runtime_expression(expression, state.variables)
        return result

    @activity.defn
    async def get_child_workflow(
        self, ref: str, task: RunTask, state: State
    ) -> Workflow:
        # Handle Temporal serialization - reconstruct models if they arrive as dicts
        if isinstance(task, dict):
            task = RunTask(**task)

        if isinstance(state, dict):
            state = State(**state)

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
        child_workflow_handle = self.client.get_workflow_handle(
            workflow_id=child_workflow_id
        )
        return await child_workflow_handle.query(query)


class EncoreActivities:
    """
    Activities for Encore integration.
    """

    def __init__(self, session: aiohttp.ClientSession):
        self.session = session
        self.logger = activity.logger
        from dotenv import load_dotenv

        load_dotenv()
        self.api_key = os.getenv("ENCORE_API_KEY")

        # TODO: pass environment from workflow invocation along with dsl and variables
        self.environment = os.getenv("PLATFORM_ENVIRONMENT_ID")

    async def encore_request(
        self,
        method: str,
        endpoint: str,
        api_key: str = None,
        token: str = None,
        payload: dict = None,
        params: dict = None,
        headers: dict = None,
    ) -> dict:
        # prepare url
        base_url = os.getenv("ENCORE_API_URL", "http://localhost:4000")
        url = urljoin(base_url, endpoint)

        # prepare headers
        if headers is None:
            headers = {}
        if api_key:
            headers["X-API-Key"] = api_key
        if token:
            headers["Authorization"] = f"Bearer {token}"
        # send request
        async with self.session.request(
            method=str(method), url=url, headers=headers, data=payload, params=params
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
            content = await response.json()
        return content

    @activity.defn
    async def secrets_list_variables(self, token: str = None) -> dict:
        """GET /environment/:environmentId/variables"""
        params = {
            "scope": "environment",
            "includeSecrets": "true",
        }
        variables = await self.encore_request(
            method=HTTPMethod.GET,
            endpoint=f"/environment/{self.environment}/variables",
            api_key=self.api_key,
            token=token,
            params=params,
        )
        return variables

    @activity.defn
    async def secrets_resolve_variables(self, token: str = None) -> dict:
        """GET /environment/:environmentId/resolve"""
        params = {
            # TODO: provide once given to worker
            # "workspaceId": "",
            # "projectId": "",
            # "flowId": "",
        }
        results = await self.encore_request(
            method=HTTPMethod.GET,
            endpoint=f"/environment/{self.environment}/resolve",
            api_key=self.api_key,
            token=token,
            params=params,
        )
        assert results.get("environmentId") == str(self.environment)
        # unpack results and return as key-value pairs {"name": "resolvedValue"}
        secrets = {}
        for _, var in results.get("resolved", {}).items():
            secrets[var.get("name")] = var.get("resolvedValue")
        return secrets

    @activity.defn
    async def uuidgen_next(self, count: int = 1) -> list[UUID | str]:
        """GET /uuidgen/next"""
        results = await self.encore_request(
            method=HTTPMethod.GET,
            endpoint="/uuidgen/next",
            params={"count": count},
        )
        return results.get("uuids", [])

    @activity.defn
    async def get_flow(self, flow_id: UUID | str) -> dict:
        """GET /flow/:flowId"""
        result = await self.encore_request(
            method=HTTPMethod.GET,
            endpoint=f"/flow/{flow_id}",
            api_key=self.api_key,
        )
        return result.get("data", {})

    @activity.defn
    async def get_configuration(self, configuration_id: UUID | str) -> dict:
        """GET /configuration/:id"""
        result = await self.encore_request(
            method=HTTPMethod.GET,
            endpoint=f"/configuration/{configuration_id}",
            api_key=self.api_key,
        )
        return result.get("data", {})

    @activity.defn
    async def list_trigger_rules(
        self, organization_id: UUID | str, event_source: str
    ) -> list:
        """GET /trigger-rules"""
        result = await self.encore_request(
            method=HTTPMethod.GET,
            endpoint="/trigger-rules",
            api_key=self.api_key,
            params={
                "organizationId": str(organization_id),
                "eventSource": event_source,
                "enabled": "true",
            },
        )
        return result.get("data", {})

    @activity.defn
    async def update_item(self, item_id: UUID | str, updates: dict) -> dict:
        """PATCH /items/:id"""
        result = await self.encore_request(
            method=HTTPMethod.PATCH,
            endpoint=f"/items/{item_id}",
            api_key=self.api_key,
            payload=json.dumps(updates),
            headers={"Content-Type": "application/json"},
        )
        return result.get("data", {})

    @activity.defn
    async def get_item(self, item_id: UUID | str, project_id: UUID | str) -> dict:
        """GET /items/:id"""
        result = await self.encore_request(
            method=HTTPMethod.GET,
            endpoint=f"/items/{item_id}",
            api_key=self.api_key,
            params={"projectId": str(project_id)},
        )
        return result.get("data", {})
