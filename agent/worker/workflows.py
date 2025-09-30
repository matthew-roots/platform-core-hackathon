import asyncio
import json
import re
from datetime import timedelta
from typing import Any, Sequence

import jsonpath
from temporalio import workflow
from temporalio.client import WorkflowExecutionStatus
from temporalio.common import RawValue
from temporalio.workflow import ParentClosePolicy

with workflow.unsafe.sandbox_unrestricted():
    from custom_steps import MODULE_MANIFEST
    from dsl.models import (
        Workflow,
        TaskList,
        Task,
        CallFunction,
        DoTask,
        ForTask,
        RunTask,
        SwitchTask,
        TryTask,
        RuntimeExpression,
        ProcessReturnType,
    )
    from dsl.classes import DSLInput, State, RuntimeExpressionArg
    from dsl.exceptions import (
        FlowDirectiveContinue,
        FlowDirectiveExit,
        FlowDirectiveEnd,
        FlowDirectiveGoto,
        DSLAuthorizationError,
        DSLValidationError,
    )
    from .actions import raise_directive
    from .activities import DSLActivities, EncoreActivities
    from utils.io_transformations import resolve_task_parameters
    from utils.runtime_expression import evaluate_runtime_expression
    from utils.schema_validation import validate_schema
    from utils.task_handlers import (
        handle_task_condition,
        handle_task_import,
        handle_task_input,
        handle_task_output,
        handle_task_export,
    )
    from interfaces import (
        PlatformWorkflowInput,
        EncoreRunWorkflowInput,
        MatchingRule,
        TriggerEvents,
        MatchingRuleOperator,
    )


@workflow.defn
class DSLWorkflow:
    @workflow.init
    def __init__(self, input: DSLInput) -> None:
        self.dsl: Workflow = input.workflow
        initial_data = {arg.value: dict() for arg in RuntimeExpressionArg}
        self.state: State = State(
            variables=initial_data | input.variables,
        )
        # prevent $secrets from being injected directly from DSLInput
        # and should be declared in workflow.use instead
        self.state.secrets = {}
        self.current_ref = None
        self.ref_history = []
        self.logger = workflow.logger
        self.__hitl_approved = False
        self.__hitl_approval_code = None
        self.__hitl_next = None

    @workflow.signal(dynamic=True)
    def dynamic_signal(self, name: str, args: Sequence[RawValue]) -> None:
        self.logger.warning(f"Received unhandled signal: {name} with args: {args}")

    @workflow.signal
    def hitl_approve(self, approval_code: str = None, approved: bool = False) -> None:
        # Called by your app/service when the human approves
        if self.__hitl_approval_code is None:
            self.logger.warning("HITL approval code not set, ignoring approval signal.")
            return
        if self.__hitl_approval_code != approval_code:
            self.logger.warning(
                "HITL approval code does not match, ignoring approval signal."
            )
            return
        self.__hitl_approved = approved
        # TODO: replace with task directive
        self.__hitl_next = "continue"

    @workflow.query
    def get_current_ref(self) -> str:
        return self.current_ref

    @workflow.query
    def get_ref_history(self) -> list:
        return self.ref_history

    @workflow.query
    def get_workflow_status(self) -> list:
        return self.child_workflow_ids

    @workflow.run
    async def run(self, input: DSLInput) -> dict[str, Any]:
        try:
            self.child_workflow_ids = {
                workflow.info().workflow_id: {
                    "name": "main",
                    "status": WorkflowExecutionStatus.RUNNING.name,
                }
            }
            self.logger.info("Running DSL workflow")
            await self.handle_workflow_use()
            self.handle_workflow_input()
            await self.execute_dsl()
            self.handle_workflow_output()
            # clear raw workflow output (from last task)
            self.state.clear_raw_values()
            self.logger.info("DSL workflow completed")
        except (DSLAuthorizationError, DSLValidationError) as e:
            self.state.error = str(e)
        finally:
            self.child_workflow_ids[workflow.info().workflow_id]["status"] = (
                WorkflowExecutionStatus.COMPLETED.name
            )
            return self.state.variables

    async def execute_dsl(self):
        try:
            await self.execute_task(None, DoTask(do=self.dsl.do))
        except (
            FlowDirectiveEnd,
            FlowDirectiveExit,
            FlowDirectiveContinue,
            FlowDirectiveGoto,
        ):
            self.logger.warning(
                "Flow directive received from parent task, exiting workflow"
            )
            return

    async def execute_task_list(self, ref: str, task_list: TaskList):
        goto_task = None
        completed_tasks = set()

        for idx, task in enumerate(task_list):
            task_name, task_obj = next(iter(task.items()))
            if goto_task and task_name != goto_task:
                self.logger.info(f"Skipping task {task_name} due to Goto directive.")
                continue

            try:
                if goto_task:
                    self.logger.info(
                        f"Resuming at task {task_name} after Goto directive."
                    )
                this_ref = f"{ref}/{idx}/{task_name}"
                await self.execute_task(this_ref, task_obj)
                goto_task = None
                completed_tasks.add(task_name)

            except FlowDirectiveContinue:
                self.logger.info(f"Continuing to next task after {task_name}")
                goto_task = None
                continue

            except FlowDirectiveExit:
                self.logger.info(f"Exiting task list after {task_name}")
                goto_task = None
                break

            except FlowDirectiveEnd:
                self.logger.info("Shutdown flow signal received")
                goto_task = None
                raise

            except FlowDirectiveGoto as e:
                self.logger.info(f"Goto directive encountered: {e.directive}")
                goto_task = e.directive

        # set last output from last task, if present
        self.state.output = self.state.raw_output

        if goto_task and goto_task not in completed_tasks:
            self.logger.warning(f"Could not find {goto_task}, raising to parent")
            raise FlowDirectiveGoto(goto_task)

        if goto_task and goto_task in completed_tasks:
            self.logger.warning(
                f"Task {goto_task} already completed, could not go back, ending current scope."
            )
            raise FlowDirectiveEnd

    async def execute_task(self, ref: str, task: Task):
        """Executes a single task based on its type."""
        if ref:
            self.current_ref = ref
            self.ref_history.append(ref)

        # TODO: move to own custom dsl task type handler
        if (
            task.metadata
            and task.metadata.get("hitl")
            and task.metadata.get("approval_code")
        ):
            self.__hitl_approval_code = task.metadata.get("approval_code")
            await workflow.wait_condition(lambda: self.__hitl_approved)
            # re-arm HITL state
            self.__hitl_approved = False
            self.__hitl_approval_code = None

        if isinstance(task, DoTask):
            this_ref = f"{ref}/do" if ref else "/do"
            await self.execute_task_list(this_ref, task.do)

        elif isinstance(task, ForTask):
            # used to iterate over a collection of items, and conditionally perform a task for each of them.
            iterable = await workflow.execute_local_activity_method(
                DSLActivities.runtime_expression,
                args=[ref, task.for_.in_, self.state],
                start_to_close_timeout=timedelta(minutes=1),
            )
            if not hasattr(iterable, "__iter__"):
                self.logger.warning("ForTask input is not iterable")
                return

            for idx, value in enumerate(iterable):
                # add values of for.each and for.at to state if given
                # https://github.com/serverlessworkflow/specification/blob/main/dsl-reference.md#for
                if task.for_.at:
                    self.state.raw_input |= {"$" + task.for_.at: idx}
                if task.for_.each:
                    self.state.raw_input |= {"$" + task.for_.each: value}
                this_ref = f"{ref}/for/{idx}"
                try:
                    await self.execute_task(this_ref, DoTask(do=task.do))
                finally:
                    self.state.pop_arg("$" + task.for_.at)
                    self.state.pop_arg("$" + task.for_.each)

        elif isinstance(task, SwitchTask):
            # used to dynamically select and execute one of multiple alternative paths based on specified conditions
            for case in task.switch:
                # evaluate the condition for each case
                case_key, case_obj = next(iter(case.items()))

                if case_key == "default":
                    continue

                jq_result = await workflow.execute_local_activity_method(
                    DSLActivities.runtime_expression,
                    args=[ref, case_obj.when, self.state],
                    start_to_close_timeout=timedelta(minutes=1),
                )
                if jq_result is True:
                    self.logger.info(f"Executing SwitchCase: {case_key}")
                    self.handle_task_directive(case_obj)

            # do default case if no other case matched
            else:
                self.logger.warning("No matching case found, executing default case.")
                self.handle_task_directive(case_obj)

        elif isinstance(task, TryTask):
            # used to attempt executing a specified task, and to handle any resulting errors gracefully,
            # allowing the workflow to continue without interruption.
            try:
                this_ref = f"{ref}/try"
                await self.execute_task_list(this_ref, task.try_)
            except Exception as e:
                self.logger.error(f"Exception in TryTask: {e}")
                this_ref = f"{ref}/catch"
                self.state.raw_input |= {task.catch.as_: str(e)}
                await self.execute_task(this_ref, DoTask(do=task.catch.do))

        elif isinstance(task, RunTask) and task.run.workflow:
            self.logger.info(
                f"Attempting to run subflow: {task.run.workflow.namespace}/{task.run.workflow.name}@{task.run.workflow.version}"
            )
            if self.dsl.document.namespace != task.run.workflow.namespace:
                self.logger.warning(
                    "Trying to access a workflow from a different namespace from the parent workflow."
                )
            child_workflow = await workflow.execute_local_activity_method(
                DSLActivities.get_child_workflow,
                args=[ref, task, self.state],
                start_to_close_timeout=timedelta(minutes=1),
            )
            subflow_input = task.run.workflow.input
            subflow_variables = {}
            if subflow_input:
                # evaluate subflow input if given
                if isinstance(subflow_input, dict):
                    for input_key, input_value in subflow_input.items():
                        jq_result = evaluate_runtime_expression(
                            input_value, self.state.variables
                        )
                        subflow_variables |= {input_key: jq_result}

                elif isinstance(subflow_input, RuntimeExpression):
                    subflow_variables = evaluate_runtime_expression(
                        subflow_input, self.state
                    )

            dsl_input = DSLInput(
                workflow=child_workflow,
                variables=subflow_variables,
            )
            workflow_id = workflow.info().workflow_id
            subflow_id = str(workflow.uuid4())
            this_id = f"{workflow_id}-child-{subflow_id}"

            # Execute child workflow
            results = await workflow.execute_child_workflow(
                workflow=DSLWorkflow.run,
                arg=dsl_input,
                id=this_id,
            )

            # Get child ref history
            child_ref_history = await workflow.execute_local_activity(
                DSLActivities.query_child_workflow,
                args=[this_id, "get_ref_history"],
                start_to_close_timeout=timedelta(seconds=30),
            )

            # Update parent ref history
            for history in child_ref_history:
                prefixed_history = ref + history
                self.ref_history.append(prefixed_history)

            output_state = State(variables=results)
            # TODO: handle other process return types
            if task.run.return_ == ProcessReturnType.STDOUT.value:
                self.state.output = output_state.output

        elif (
            isinstance(task, CallFunction)
            and task.metadata
            and task.metadata.get("type") == "module"
        ):
            if not handle_task_condition(ref, task, self.state, self.logger):
                self.logger.info(
                    f"Skipping task {ref} due to condition evaluating to False."
                )
                self.handle_task_directive(task)
                return  # skip task execution

            # handle custom module (i.e. CallLLMWorkflow, FormatODRWorkflow, DocPrepWorkflow)
            workflow_id = workflow.info().workflow_id
            subflow_id = str(workflow.uuid4())
            this_id = f"{workflow_id}-module-{subflow_id}"

            workflow.logger.info(f"Task metadata: {task.model_dump()}")
            workflow.logger.info(f"Ref: {ref}")

            # Pre-task actions
            handle_task_import(ref, task, self.state, self.logger)
            handle_task_input(ref, task, self.state, self.logger)
            args = resolve_task_parameters(task.with_, self.state.variables)

            # Inject $execution metadata into args for child workflows
            if self.state.execution:
                args[RuntimeExpressionArg.EXECUTION.value] = self.state.execution

            # flush raw_input
            self.state.clear_raw_values()

            # Human-in-the-loop
            # TODO: move to own module
            if re.match(r"^(review):(\d+[.]\d+[.]\d+)", task.call):
                # set item status to REVIEW and assignedToUser/assignedTo to reviewer_id
                item_id = args.get("item")
                project_id = args.get("project")
                reviewer_id = args.get("reviewer")
                exception_reason = args.get("exception_reason")
                updates = {
                    "projectId": project_id,
                    "status": "REVIEW",
                }
                if reviewer_id:
                    updates["assignedTo"] = reviewer_id
                results = await workflow.execute_local_activity_method(
                    EncoreActivities.update_item,
                    args=[item_id, updates],
                    start_to_close_timeout=timedelta(minutes=1),
                )
                self.logger.info(
                    f"Set item {item_id} to REVIEW status, assigned to {reviewer_id}"
                )
                module_output = {
                    "item": {
                        "before": results,
                    },
                    "exception_reason": exception_reason,
                }

                # pause workflow
                self.__hitl_approval_code = str(args.get("approval_code"))
                await workflow.wait_condition(lambda: self.__hitl_next == "continue")

                # fetch updated item after review
                results = await workflow.execute_local_activity_method(
                    EncoreActivities.get_item,
                    args=[item_id, project_id],
                    start_to_close_timeout=timedelta(minutes=1),
                )
                module_output["item"]["after"] = results

                # update output with signaled approval result
                module_output["approved"] = self.__hitl_approved

                # re-arm HITL state
                self.__hitl_approved = False
                self.__hitl_approval_code = None
                self.__hitl_next = None

            # Custom modules
            else:
                manifest_item = MODULE_MANIFEST.get(task.call)

                if manifest_item:
                    child_handle = await workflow.start_child_workflow(
                        # ref workflow by class name to avoid import overhead of dependencies
                        workflow=manifest_item.workflow,
                        arg=args,
                        id=this_id,
                        task_queue=manifest_item.task_queue,
                    )
                    self.child_workflow_ids[child_handle.id] = {
                        "name": ref.split("/").pop(),
                        "status": WorkflowExecutionStatus.RUNNING.name,
                        "outputs": None,
                    }

                    try:
                        module_output = await child_handle
                    except Exception:
                        self.child_workflow_ids[child_handle.id]["status"] = (
                            WorkflowExecutionStatus.FAILED.name
                        )
                    else:
                        self.child_workflow_ids[child_handle.id]["status"] = (
                            WorkflowExecutionStatus.COMPLETED.name
                        )
                        self.child_workflow_ids[child_handle.id]["outputs"] = (
                            module_output
                        )

                    # NOTE: Child workflow output should always be a dict
                    if module_output is None or isinstance(module_output, dict):
                        self.state.raw_output = module_output or {}

            # Post-task actions
            handle_task_output(ref, task, self.state, module_output, self.logger)
            handle_task_export(ref, task, self.state, module_output, self.logger)

        # Rest of task types
        else:
            this_state: State = await workflow.execute_activity_method(
                DSLActivities.task,
                args=[ref, task, self.state],
                start_to_close_timeout=timedelta(minutes=1),
            )
            self.state.update(this_state.variables)

        # Cleanup
        self.state.clear_arg(RuntimeExpressionArg.INPUT.value)
        self.state.clear_raw_values()
        self.state.raw_input = self.state.pop_arg(RuntimeExpressionArg.OUTPUT.value)
        self.handle_task_directive(task)

    async def handle_workflow_use(self) -> None:
        """Evaluates the defined workflow's reusable components"""
        # https://github.com/serverlessworkflow/specification/blob/main/dsl-reference.md#use
        use = self.dsl.use
        if use is None:
            return

        # TODO: Implement handling of the following workflow.use properties:
        # authentications, errors, extensions, functions
        # retries, secrets, timeouts, catalogs
        if use.secrets:
            await self.handle_workflow_secrets()

    async def handle_workflow_secrets(self) -> None:
        """Evaluates the defined workflow's secrets and populates state.secrets with allowed keys"""
        use = self.dsl.use
        results = await workflow.execute_local_activity_method(
            EncoreActivities.secrets_list_variables,
            args=[],
            start_to_close_timeout=timedelta(minutes=1),
        )
        available_secrets = {var["key"] for var in results.get("data")}
        not_allowed_secrets = set(use.secrets) - available_secrets
        if not_allowed_secrets:
            raise DSLAuthorizationError(
                f"Secrets not available in target environment: {not_allowed_secrets}"
            )
        for secret in use.secrets:
            self.state.secrets[secret] = None

    def handle_workflow_input(self):
        """Evaluated on Raw workflow input and produces Transformed workflow input"""
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
        }
        if not self.dsl.input:
            self.logger.warning("No input defined for workflow.")
            return

        # validate workflow raw_input against schema
        validate_schema(self.state.raw_input, self.dsl.input.schema_)

        # transform workflow input to first task input [raw_input] -> [raw_input]
        if self.dsl.input.from_ is None:
            return

        resolved_raw_input = resolve_task_parameters(
            self.dsl.input.from_, self.state.variables
        )
        self.state.raw_input = (
            resolved_raw_input
            if isinstance(self.dsl.input.from_, RuntimeExpression)
            else (self.state.raw_input | resolved_raw_input)
        )

    def handle_workflow_output(self):
        """Evaluated on Last task's transformed output and produces Transformed workflow output"""
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.CONTEXT,
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
        }
        if not self.dsl.output:
            self.logger.warning(
                "No output defined for workflow, defaulting to identity expression."
            )
            self.state.output = self.state.raw_output
            return

        # transform raw workflow output [raw_output] -> [$output]
        if self.dsl.output.as_ is None:
            self.logger.warning(
                "No output definition for workflow, defaulting to identity expression."
            )
            self.state.output = self.state.raw_output
            return

        resolved_output = resolve_task_parameters(
            self.dsl.output.as_, self.state.variables
        )

        # validate workflow $output against schema
        validate_schema(resolved_output, self.dsl.output.schema_)

        self.state.output = (
            resolved_output
            if isinstance(self.dsl.output.as_, RuntimeExpression)
            else (self.state.output | resolved_output)
        )

    def handle_task_directive(self, task: Task) -> None:
        """Handles the directive of a task."""
        if task.then:
            self.logger.info(f"Executing `then` directive -> {task.then}")
            raise_directive(task.then)


# TODO: move to utils or own activity
def evaluate_trigger_matchers(
    matchers: list[MatchingRule | dict], context: TriggerEvents
) -> bool:
    context_data = context.model_dump(mode="json")

    # If context_data has a body that's Base64 encoded string, decode it to JSON for JSONPath queries
    if "body" in context_data and isinstance(context_data["body"], str):
        try:
            import base64

            # Try to decode as Base64 first
            body_bytes = base64.b64decode(context_data["body"])
            body_str = body_bytes.decode("utf-8")
            body_json = json.loads(body_str)
            context_data["body"] = body_json
        except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
            # If Base64 decoding fails, try direct JSON parsing
            try:
                body_json = json.loads(context_data["body"])
                context_data["body"] = body_json
            except json.JSONDecodeError:
                # If both fail, keep the original body string
                pass

    for matcher in matchers:
        if isinstance(matcher, dict):
            matcher = MatchingRule.model_validate(matcher)

        # extract target field value using jsonpath (use our modified context_data)
        match_targets = jsonpath.findall(matcher.field, context_data)

        if not match_targets:
            return False

        match_target: str = match_targets[0]  # only get the 1st match

        # handle case sensitivity
        if not matcher.case_sensitive:
            match_target = match_target.lower()
            matcher.value = matcher.value.lower()

        # if rule matches, continue to next rule
        # if any rule does not match, return False
        if matcher.operator == MatchingRuleOperator.EQUALS and (
            match_target == matcher.value
        ):
            continue
        elif matcher.operator == MatchingRuleOperator.CONTAINS and (
            matcher.value in match_target
        ):
            continue
        elif matcher.operator == MatchingRuleOperator.REGEX and re.match(
            matcher.value, match_target
        ):
            continue
        elif matcher.operator == MatchingRuleOperator.STARTS_WITH and (
            match_target.startswith(matcher.value)
        ):
            continue
        elif matcher.operator == MatchingRuleOperator.ENDS_WITH and (
            match_target.endswith(matcher.value)
        ):
            continue
        return False

    # if reached this point, all rules have either matched or no rules to evaluate
    return True


@workflow.defn
class EncoreRunWorkflow:
    @workflow.init
    def __init__(self, input: EncoreRunWorkflowInput) -> None:
        self.logger = workflow.logger

    @workflow.run
    async def run(self, input: EncoreRunWorkflowInput) -> dict:
        flow_id = input.flow_id
        config_id = input.configuration_id

        self.logger.info(f"Starting flow execution for flow: {flow_id}")

        # Fetch flow and UUID generation
        uuid_fut = workflow.execute_local_activity_method(
            EncoreActivities.uuidgen_next,
            start_to_close_timeout=timedelta(minutes=1),
        )
        flow_fut = workflow.execute_local_activity_method(
            EncoreActivities.get_flow,
            arg=flow_id,
            start_to_close_timeout=timedelta(minutes=1),
        )

        # Prepare futures list
        futures = [uuid_fut, flow_fut]

        # If configuration ID provided, fetch configuration
        if config_id:
            config_fut = workflow.execute_local_activity_method(
                EncoreActivities.get_configuration,
                arg=config_id,
                start_to_close_timeout=timedelta(minutes=1),
            )
            futures.append(config_fut)

        # Gather results
        results = await asyncio.gather(*futures)
        uuid_results = results[0]
        flow_results = results[1]
        config_results = results[2] if len(results) > 2 else None

        workflow_json = flow_results.get("specification", {})
        id = str(uuid_results[0])

        # Merge variables: configuration variables (if any) + request variables
        # Request variables override configuration variables
        variables = {}
        if config_results:
            # Start with configuration variables
            config_variables = config_results.get("value", {})
            variables.update(config_variables)
            self.logger.info(
                "Loaded configuration variables",
                {"configurationId": config_id, "configVariables": config_variables},
            )

        # Override with request variables
        if input.variables:
            variables.update(input.variables)
        self.logger.info(
            "Final merged variables",
            {"requestVariables": input.variables or {}, "mergedVariables": variables},
        )

        # Add execution metadata to variables
        variables["$execution"] = {
            "flowId": flow_id,
            "configurationId": config_id,
            "organizationId": input.organization_id,
            "executedAt": workflow.now().isoformat(),
        }

        # Prepare DSLInput
        dsl_input = DSLInput(
            workflow=Workflow.model_validate(workflow_json),
            variables=variables,
        )

        # Execute the DSL workflow
        try:
            handle = await workflow.start_child_workflow(
                workflow=DSLWorkflow.run,
                arg=dsl_input,
                id=id,
                parent_close_policy=ParentClosePolicy.ABANDON,
            )

            self.logger.info(f"Started workflow execution for flow: {flow_id}")
            return {"id": handle.id}

        except Exception as e:
            self.logger.error(f"Error executing workflow for flow {flow_id}: {e}")
            return {"data": None, "error": str(e)}


@workflow.defn
class TriggerWorkflow:
    @workflow.init
    def __init__(self, input: PlatformWorkflowInput) -> None:
        self.logger = workflow.logger

    @workflow.run
    async def run(self, input: PlatformWorkflowInput) -> dict:
        # Retrieve routing rules from Trigger Management Service
        trigger_source = input.event.source_type.value
        organization_id = input.organization_id
        trigger_rules = await workflow.execute_local_activity_method(
            EncoreActivities.list_trigger_rules,
            args=[organization_id, trigger_source],
            start_to_close_timeout=timedelta(minutes=1),
        )
        if not trigger_rules:
            self.logger.info(
                f"No trigger rules found for source type: {trigger_source}"
            )
            return {"data": []}

        # Evaluate list of trigger rules
        triggers = []
        match_context = input.event.original_event
        for trigger_rule in trigger_rules:
            matchers = trigger_rule.get("matchers")
            is_match = evaluate_trigger_matchers(matchers, match_context)
            if not is_match:
                continue
            trigger = {
                "workflow_id": trigger_rule.get("workflowId"),
                "configuration_id": trigger_rule.get("configurationId"),
                "organization_id": trigger_rule.get("organizationId"),
            }
            triggers.append(trigger)

        if not triggers:
            self.logger.info("No matching trigger rules found.")
            return {"data": []}

        # For each trigger, execute the associated workflow
        handles = []
        for trigger in triggers:
            flow_id = trigger.get("workflow_id")
            config_id = trigger.get("configuration_id")
            # fetch flow and config from encore
            uuid_fut = workflow.execute_local_activity_method(
                EncoreActivities.uuidgen_next,
                start_to_close_timeout=timedelta(minutes=1),
            )
            flow_fut = workflow.execute_local_activity_method(
                EncoreActivities.get_flow,
                arg=flow_id,
                start_to_close_timeout=timedelta(minutes=1),
            )
            futures = [uuid_fut, flow_fut]
            if config_id:
                config_fut = workflow.execute_local_activity_method(
                    EncoreActivities.get_configuration,
                    arg=config_id,
                    start_to_close_timeout=timedelta(minutes=1),
                )
                futures.append(config_fut)

            # gather and unpack results
            uuid_results, flow_results, *config_results = await asyncio.gather(*futures)
            workflow_json = flow_results.get("specification", {})
            variables = config_results[0].get("value", {}) if config_results else {}
            id = str(uuid_results[0])
            dsl_workflow = Workflow.model_validate(workflow_json)

            # try to get trigger inputKey from workflow metadata
            # inject to variables if found
            try:
                trigger_input_key = dsl_workflow.document.metadata["trigger"][
                    "inputKey"
                ]
                variables[trigger_input_key] = input.event.original_event
            except (AttributeError, KeyError, TypeError):
                self.logger.warning(
                    "No trigger inputKey found in workflow metadata, won't pass original event to DSL workflow."
                )

            # prepare DSLInput
            dsl_input = DSLInput(
                workflow=dsl_workflow,
                variables=variables,
            )

            # Trigger Customer/Organization Workflow
            handle = await workflow.start_child_workflow(
                workflow=DSLWorkflow.run,
                arg=dsl_input,
                id=id,
            )
            handles.append(handle)

            # Get status of Workflow run
            # [handles] in the workflow context could not directly fetch status
            # this could only be done via signals from the child workflow to update the parent
            # or create an activity that would describe the workflow handle

        # Step 4. Collect results and update billing/usage records
        results = await asyncio.gather(*handles)

        # could get results from the handle after awaiting
        for handle in handles:
            self.logger.info(f"Child workflow {handle.id} has state: {handle._state}")

        return {"data": results}
