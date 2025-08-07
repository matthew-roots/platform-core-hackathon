from datetime import timedelta
from typing import Dict, Any, Optional

from temporalio import workflow as temporal_workflow

with temporal_workflow.unsafe.sandbox_unrestricted():
    from agent.dsl.models import (
        Workflow,
        TaskList,
        Task,
        CallTask,
        ForkTask,
        DoTask,
        EmitTask,
        ForTask,
        ListenTask,
        RaiseTask,
        RunTask,
        SetTask,
        SwitchTask,
        TryTask,
        WaitTask,
        ProcessReturnType,
        RuntimeExpression,
    )
    from agent.dsl.classes import DSLInput, State
    from agent.dsl.exceptions import (
        FlowDirectiveContinue,
        FlowDirectiveExit,
        FlowDirectiveEnd,
        FlowDirectiveGoto,
    )
    from .actions import raise_directive
from .activities import (
    run_script_activity,
    wait_activity,
    evaluate_runtime_expression_activity,
    http_call_activity,
)


@temporal_workflow.defn
class DSLWorkflow:
    @temporal_workflow.run
    async def run(self, input: DSLInput) -> Dict[str, Any]:
        temporal_workflow.logger.info("Running DSL workflow")
        state = State(
            variables=input.variables,
        )
        await self.execute_workflow(workflow=input.workflow, state=state)
        temporal_workflow.logger.info("DSL workflow completed")
        return state.variables

    async def execute_workflow(self, workflow: Workflow, state: State):
        root_tasks: TaskList = workflow.do
        try:
            await self.execute_task_list(root_tasks, state)
        except (
            FlowDirectiveEnd,
            FlowDirectiveExit,
            FlowDirectiveContinue,
            FlowDirectiveGoto,
        ):
            temporal_workflow.logger.warning(
                "Flow directive received from parent task, exiting workflow"
            )
            return

    async def execute_task_list(self, task_list: TaskList, state: State):
        goto_task = None
        completed_tasks = set()

        for task in task_list:
            task_name, task_obj = next(iter(task.items()))

            if goto_task and task_name != goto_task:
                temporal_workflow.logger.info(
                    f"Skipping task {task_name} due to Goto directive."
                )
                continue

            try:
                if goto_task:
                    temporal_workflow.logger.info(
                        f"Resuming at task {task_name} after Goto directive."
                    )
                await self.execute_task(task_obj, state)
                goto_task = None
                completed_tasks.add(task_name)

            except FlowDirectiveContinue:
                temporal_workflow.logger.info(
                    f"Continuing to next task after {task_name}"
                )
                goto_task = None
                continue

            except FlowDirectiveExit:
                temporal_workflow.logger.info(f"Exiting task list after {task_name}")
                goto_task = None
                break

            except FlowDirectiveEnd:
                temporal_workflow.logger.info("Shutdown flow signal received")
                goto_task = None
                raise

            except FlowDirectiveGoto as e:
                temporal_workflow.logger.info(
                    f"Goto directive encountered: {e.directive}"
                )
                goto_task = e.directive

        if goto_task and goto_task not in completed_tasks:
            temporal_workflow.logger.warning(
                f"Could not find {goto_task}, raising to parent"
            )
            raise FlowDirectiveGoto(goto_task)

        if goto_task and goto_task in completed_tasks:
            temporal_workflow.logger.warning(
                f"Task {goto_task} already completed, could not go back, ending current scope."
            )
            raise FlowDirectiveEnd

    async def execute_task(self, task: Task, state: State):
        """Executes a single task based on its type."""
        # Pre-task actions
        await self.handle_task_condition(task, state)
        await self.handle_task_import(task, state)
        await self.handle_task_input(task, state)

        # Task action
        result = None
        if isinstance(task, CallTask):
            # used to call services and/or functions.
            temporal_workflow.logger.info("Executing CallTask")
            if task.call == "http":
                result = await temporal_workflow.execute_activity(
                    http_call_activity,
                    args=[task, state],
                    start_to_close_timeout=timedelta(minutes=1),
                )
            else:
                raise NotImplementedError(
                    f"CallTask for {task.call} is not implemented yet."
                )

        elif isinstance(task, ForkTask):
            # used to define one or more subtasks to perform concurrently.
            raise NotImplementedError("ForkTask is not implemented yet.")

        elif isinstance(task, DoTask):
            # used to define one or more subtasks to perform in sequence.
            # raise NotImplementedError("DoTask is not implemented yet.")
            temporal_workflow.logger.info("Executing DoTask")
            await self.execute_task_list(task.do, state)

        elif isinstance(task, EmitTask):
            # used to emit events.
            raise NotImplementedError("EmitTask is not implemented yet.")

        elif isinstance(task, ForTask):
            # used to iterate over a collection of items, and conditionally perform a task for each of them.
            temporal_workflow.logger.info("Executing ForTask")
            iterrable = await temporal_workflow.execute_activity(
                evaluate_runtime_expression_activity,
                args=[task.for_.in_, state],
                start_to_close_timeout=timedelta(minutes=1),
            )

            for idx, value in enumerate(iterrable):
                temporal_workflow.logger.info(
                    f"> ForTask {task.for_.each}={value} at index {task.for_.at}={idx}"
                )
                # Simulate processing each item in the iterable
                await self.execute_task_list(task.do, state)

        elif isinstance(task, ListenTask):
            # used to listen for an event or more.
            # raise NotImplementedError("ListenTask is not implemented yet.")
            temporal_workflow.logger.info("Executing ListenTask")

        elif isinstance(task, RaiseTask):
            # used to raise an error and potentially fault the workflow.
            raise NotImplementedError("RaiseTask is not implemented yet.")

        elif isinstance(task, RunTask):
            # used to run a container, a script , a shell command or even another workflow
            temporal_workflow.logger.info("Executing RunTask")
            if task.run.container:
                raise NotImplementedError(
                    "RunTask with container is not implemented yet."
                )
            elif task.run.shell:
                raise NotImplementedError("RunTask with shell is not implemented yet.")
            elif task.run.script:
                result = await temporal_workflow.execute_activity(
                    run_script_activity,
                    arg=task.run.script,
                    start_to_close_timeout=timedelta(minutes=1),
                )

                result_map = {
                    ProcessReturnType.CODE: result.code,
                    ProcessReturnType.STDOUT: result.stdout,
                    ProcessReturnType.STDERR: result.stderr,
                    ProcessReturnType.ALL: result,
                    ProcessReturnType.NONE: None,
                }
                output = result_map.get(task.run.return_)
                temporal_workflow.logger.info(f"Script executed with {output}")
            elif task.run.workflow:
                temporal_workflow.logger.info(
                    f"Running workflow: {task.run.workflow.namespace}.{task.run.workflow.name} v{task.run.workflow.version}"
                )

        elif isinstance(task, SetTask):
            # used to dynamically set the workflow's data during the its execution
            raise NotImplementedError("SetTask is not implemented yet.")

        elif isinstance(task, SwitchTask):
            # used to dynamically select and execute one of multiple alternative paths based on specified conditions
            for case in task.switch:
                # evaluate the condition for each case
                case_key, case_obj = next(iter(case.items()))

                if case_key == "default":
                    continue

                jq_result = await temporal_workflow.execute_activity(
                    evaluate_runtime_expression_activity,
                    args=[case_obj.when, state],
                    start_to_close_timeout=timedelta(minutes=1),
                )
                if jq_result is True:
                    temporal_workflow.logger.info(f"Executing SwitchCase: {case_key}")
                    raise_directive(case_obj.then)

            # do default case if no other case matched
            else:
                temporal_workflow.logger.warning(
                    "No matching case found, executing default case."
                )
                raise_directive(case_obj.then)

        elif isinstance(task, TryTask):
            # used to attempt executing a specified task, and to handle any resulting errors gracefully, allowing the workflow to continue without interruption.
            temporal_workflow.logger.info("Executing TryTask")
            try:
                await self.execute_task_list(task.try_, state)
                raise Exception("Simulated exception in TryTask")
            except Exception as e:
                temporal_workflow.logger.error(f"Exception in TryTask: {e}")
                exception_tasks: TaskList = task.catch.do
                if exception_tasks:
                    await self.execute_task_list(exception_tasks, state)

        elif isinstance(task, WaitTask):
            # used to pause or wait for a specified duration before proceeding to the next task.
            duration = task.wait

            await temporal_workflow.execute_activity(
                wait_activity,
                arg=duration,
                start_to_close_timeout=timedelta(minutes=1),
            )

        else:
            raise ValueError(f"Unknown task type: {type(task)}")

        # Post-task actions
        await self.handle_task_output(task, state, result)
        await self.handle_task_export(task, state, result)
        self.handle_task_directive(task)

    async def handle_task_condition(self, task: Task, state: State) -> None:
        """Handles the condition of a task.
        [raw input] -> [task.if]
        """
        pass

    async def handle_task_import(self, task: Task, state: State) -> None:
        """Handles the import of a task.
        [raw input] -> [input.schema] -> [validated input]
        """
        pass

    async def handle_task_input(self, task: Task, state: State) -> None:
        """Handles the input of a task.
        [validated input] -> [input.from] -> [$input]
                                          -> [task def]
        """
        pass

    async def handle_task_output(
        self, task: Task, state: State, result: Optional[Any] = None
    ) -> None:
        """Handles the output of a task.
        [raw output] -> [output.as] -> [$output]
                                    -> [output.schema]
                                    -> [next task: raw input]
        """
        if result is None or task.output is None:
            temporal_workflow.logger.warning(
                "No result or output defined to handle for task, skipping output handling."
            )
            return

        output_as = task.output.as_
        if output_as is None:
            temporal_workflow.logger.warning(
                "No output definition provided, skipping output handling."
            )
            return

        if isinstance(output_as, dict):
            this_state = State(variables=result)
            output = {}
            for output_key, output_value in output_as.items():
                jq_result = await temporal_workflow.execute_activity(
                    evaluate_runtime_expression_activity,
                    args=[output_value, this_state],
                    start_to_close_timeout=timedelta(minutes=1),
                )
                output[output_key] = jq_result
            state.variables["output"] = output

        elif isinstance(output_as, RuntimeExpression):
            raise NotImplementedError(
                "Handling RuntimeExpression output is not implemented yet."
            )

    async def handle_task_export(
        self, task: Task, state: State, result: Optional[Any] = None
    ) -> None:
        """Handles the export of a task's output to the workflow context.
        [output.schema] -> [export.as] -> [$context]
                                       -> [export.schema]
        """
        pass

    def handle_task_directive(self, task: Task) -> None:
        """Handles the directive of a task."""
        if task.then:
            temporal_workflow.logger.info(f"Executing `then` directive -> {task.then}")
            raise_directive(task.then)
