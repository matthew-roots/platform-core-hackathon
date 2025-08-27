from datetime import timedelta
from typing import Any

from temporalio import workflow

with workflow.unsafe.sandbox_unrestricted():
    from dsl.models import (
        Workflow,
        TaskList,
        Task,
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
        DSLValidationError,
    )
    from .actions import raise_directive
    from .activities import DSLActivities
    from utils.runtime_expression import evaluate_runtime_expression
    from utils.schema_validation import validate_and_raise


@workflow.defn
class DSLWorkflow:
    @workflow.init
    def __init__(self, input: DSLInput) -> None:
        self.dsl: Workflow = input.workflow
        initial_data = {arg.value: dict() for arg in RuntimeExpressionArg}
        self.state: State = State(
            variables=initial_data | input.variables,
        )
        self.current_ref = None
        self.ref_history = []

    @workflow.query
    def get_current_ref(self) -> str:
        return self.current_ref

    @workflow.query
    def get_ref_history(self) -> list:
        return self.ref_history

    @workflow.run
    async def run(self, input: DSLInput) -> dict[str, Any]:
        try:
            workflow.logger.info("Running DSL workflow")
            await self.handle_workflow_input()
            await self.execute_dsl()
            await self.handle_workflow_output()
            # clear raw workflow output (from last task)
            self.state.clear_raw_values()
            workflow.logger.info("DSL workflow completed")
        except DSLValidationError as e:
            self.state.error = str(e)
        finally:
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
            workflow.logger.warning(
                "Flow directive received from parent task, exiting workflow"
            )
            return

    async def execute_task_list(self, ref: str, task_list: TaskList):
        goto_task = None
        completed_tasks = set()

        for idx, task in enumerate(task_list):
            task_name, task_obj = next(iter(task.items()))
            if goto_task and task_name != goto_task:
                workflow.logger.info(
                    f"Skipping task {task_name} due to Goto directive."
                )
                continue

            try:
                if goto_task:
                    workflow.logger.info(
                        f"Resuming at task {task_name} after Goto directive."
                    )
                this_ref = f"{ref}/{idx}/{task_name}"
                await self.execute_task(this_ref, task_obj)
                goto_task = None
                completed_tasks.add(task_name)

            except FlowDirectiveContinue:
                workflow.logger.info(f"Continuing to next task after {task_name}")
                goto_task = None
                continue

            except FlowDirectiveExit:
                workflow.logger.info(f"Exiting task list after {task_name}")
                goto_task = None
                break

            except FlowDirectiveEnd:
                workflow.logger.info("Shutdown flow signal received")
                goto_task = None
                raise

            except FlowDirectiveGoto as e:
                workflow.logger.info(f"Goto directive encountered: {e.directive}")
                goto_task = e.directive

        if goto_task and goto_task not in completed_tasks:
            workflow.logger.warning(f"Could not find {goto_task}, raising to parent")
            raise FlowDirectiveGoto(goto_task)

        if goto_task and goto_task in completed_tasks:
            workflow.logger.warning(
                f"Task {goto_task} already completed, could not go back, ending current scope."
            )
            raise FlowDirectiveEnd

    async def execute_task(self, ref: str, task: Task):
        """Executes a single task based on its type."""
        if ref:
            self.current_ref = ref
            self.ref_history.append(ref)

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
                workflow.logger.warning("ForTask input is not iterable")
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
                    workflow.logger.info(f"Executing SwitchCase: {case_key}")
                    self.handle_task_directive(case_obj)

            # do default case if no other case matched
            else:
                workflow.logger.warning(
                    "No matching case found, executing default case."
                )
                self.handle_task_directive(case_obj)

        elif isinstance(task, TryTask):
            # used to attempt executing a specified task, and to handle any resulting errors gracefully,
            # allowing the workflow to continue without interruption.
            try:
                this_ref = f"{ref}/try"
                await self.execute_task_list(this_ref, task.try_)
            except Exception as e:
                workflow.logger.error(f"Exception in TryTask: {e}")
                this_ref = f"{ref}/catch"
                self.state.raw_input |= {task.catch.as_: str(e)}
                await self.execute_task(this_ref, DoTask(do=task.catch.do))

        elif isinstance(task, RunTask) and task.run.workflow:
            workflow.logger.info(
                f"Attempting to run subflow: {task.run.workflow.namespace}/{task.run.workflow.name}@{task.run.workflow.version}"
            )
            if self.dsl.document.namespace != task.run.workflow.namespace:
                workflow.logger.warning(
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

        # Rest of task types
        else:
            this_state: State = await workflow.execute_activity_method(
                DSLActivities.task,
                args=[ref, task, self.state],
                start_to_close_timeout=timedelta(minutes=1),
            )
            self.state.update(this_state.variables)

        # Cleanup
        # perform task cleanup routine, except for root do task
        # in order to bubble up state to handle_workflow_output
        if not ref and isinstance(task, DoTask):
            return
        self.state.clear_arg(RuntimeExpressionArg.INPUT.value)
        self.state.clear_raw_values()
        self.state.raw_input = self.state.pop_arg(RuntimeExpressionArg.OUTPUT.value)
        self.handle_task_directive(task)

    async def handle_workflow_input(self):
        """Evaluated on Raw workflow input and produces Transformed workflow input"""
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
        }
        if not self.dsl.input:
            workflow.logger.warning("No input defined for workflow.")
            return

        # validate workflow raw_input against schema
        input_schema = self.dsl.input.schema_
        if input_schema and input_schema.format.lower() == "json":
            validate_and_raise(self.state.raw_input, input_schema.document)

        # transform workflow input to first task input [raw_input] -> [raw_input]
        input_from = self.dsl.input.from_
        if input_from is None:
            return

        if isinstance(input_from, dict):
            _input = {}
            for input_key, input_value in input_from.items():
                jq_result = evaluate_runtime_expression(
                    input_value, self.state.variables
                )
                _input[input_key] = jq_result

        elif isinstance(input_from, RuntimeExpression):
            _input = evaluate_runtime_expression(input_from, self.state.variables)

        self.state.raw_input = _input

    async def handle_workflow_output(self):
        """Evaluated on Last task's transformed output and produces Transformed workflow output"""
        # https://github.com/serverlessworkflow/specification/blob/main/dsl.md#runtime-expression-arguments
        allowed_arguments = {  # noqa
            RuntimeExpressionArg.CONTEXT,
            RuntimeExpressionArg.SECRETS,
            RuntimeExpressionArg.WORKFLOW,
            RuntimeExpressionArg.RUNTIME,
        }
        if not self.dsl.output:
            workflow.logger.warning(
                "No output defined for workflow, defaulting to identity expression."
            )
            self.state.output = self.state.raw_output
            return

        # transform raw workflow output [raw_output] -> [$output]
        output_as = self.dsl.output.as_
        if output_as is None:
            workflow.logger.warning(
                "No output definition for workflow, defaulting to identity expression."
            )
            self.state.output = self.state.raw_output
            return

        if isinstance(output_as, dict):
            output = {}
            for output_key, output_value in output_as.items():
                jq_result = evaluate_runtime_expression(
                    output_value, self.state.variables
                )
                output[output_key] = jq_result

        elif isinstance(output_as, RuntimeExpression):
            output = evaluate_runtime_expression(output_as, self.state.variables)

        # validate workflow $output against schema
        output_schema = self.dsl.output.schema_
        if output_schema and output_schema.format.lower() == "json":
            validate_and_raise(output, output_schema.document)

        self.state.output = output

    def handle_task_directive(self, task: Task) -> None:
        """Handles the directive of a task."""
        if task.then:
            workflow.logger.info(f"Executing `then` directive -> {task.then}")
            raise_directive(task.then)
