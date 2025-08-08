from datetime import timedelta
from typing import Dict, Any, Optional
from temporalio import workflow as workflow

with workflow.unsafe.sandbox_unrestricted():
    from agent.dsl.models import (
        Workflow,
        TaskList,
        Task,
        DoTask,
        ForTask,
        SwitchTask,
        TryTask,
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
from .activities import DSLActivities


@workflow.defn
class DSLWorkflow:
    @workflow.init
    def __init__(self, input: DSLInput) -> None:
        self.dsl: Workflow = input.workflow
        self.state: State = State(
            variables=input.variables,
        )
        print(self.dsl)

    @workflow.run
    async def run(self, input: DSLInput) -> Dict[str, Any]:
        workflow.logger.info("Running DSL workflow")
        await self.execute_dsl(dsl=self.dsl, state=self.state)
        workflow.logger.info("DSL workflow completed")
        return self.state.variables

    async def execute_dsl(self, dsl: Workflow, state: State):
        try:
            task_list: TaskList = dsl.do
            await self.execute_task_list(None, task_list, state)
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

    async def execute_task_list(self, ref: str, task_list: TaskList, state: State):
        goto_task = None
        completed_tasks = set()

        for task in task_list:
            task_name, task_obj = next(iter(task.items()))
            print(f"############# {task_name} {task_obj}")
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
                await self.execute_task(task_name, task_obj, state)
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

    async def execute_task(self, ref: str, task: Task, state: State):
        """Executes a single task based on its type."""
        # Pre-task actions
        await self.handle_task_condition(task, state)
        await self.handle_task_import(task, state)
        await self.handle_task_input(task, state)

        result = None

        # Execute DoTask in subflows
        if isinstance(task, DoTask):
            await self.execute_task_list(ref, task.do, state)

        elif isinstance(task, ForTask):
            # used to iterate over a collection of items, and conditionally perform a task for each of them.
            iterrable = await workflow.execute_activity_method(
                DSLActivities.runtime_expression,
                args=[ref, task.for_.in_, state],
                start_to_close_timeout=timedelta(minutes=1),
            )
            # TODO: inject idx, value to state
            for idx, value in enumerate(iterrable):
                await self.execute_task_list(ref, task.do, state)

        elif isinstance(task, SwitchTask):
            # used to dynamically select and execute one of multiple alternative paths based on specified conditions
            for case in task.switch:
                # evaluate the condition for each case
                case_key, case_obj = next(iter(case.items()))

                if case_key == "default":
                    continue

                jq_result = await workflow.execute_activity(
                    DSLActivities.runtime_expression,
                    args=[ref, case_obj.when, state],
                    start_to_close_timeout=timedelta(minutes=1),
                )
                if jq_result is True:
                    workflow.logger.info(f"Executing SwitchCase: {case_key}")
                    raise_directive(case_obj.then)

            # do default case if no other case matched
            else:
                workflow.logger.warning(
                    "No matching case found, executing default case."
                )
                raise_directive(case_obj.then)

        elif isinstance(task, TryTask):
            # used to attempt executing a specified task, and to handle any resulting errors gracefully,
            # allowing the workflow to continue without interruption.
            try:
                await self.execute_task_list(ref, task.try_, state)
            except Exception as e:
                workflow.logger.error(f"Exception in TryTask: {e}")
                await self.execute_task_list(ref, task.catch.do, state)

        # Rest of task types
        else:
            result = await workflow.execute_activity_method(
                DSLActivities.task,
                args=[ref, task, state],
                start_to_close_timeout=timedelta(minutes=1),
            )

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
            workflow.logger.warning(
                "No result or output defined to handle for task, skipping output handling."
            )
            return

        output_as = task.output.as_
        if output_as is None:
            workflow.logger.warning(
                "No output definition provided, skipping output handling."
            )
            return

        if isinstance(output_as, dict):
            this_state = State(variables=result)
            output = {}
            for output_key, output_value in output_as.items():
                jq_result = await workflow.execute_activity(
                    DSLActivities.runtime_expression,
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
            workflow.logger.info(f"Executing `then` directive -> {task.then}")
            raise_directive(task.then)
