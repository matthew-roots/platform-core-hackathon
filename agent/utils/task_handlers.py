import logging
from typing import Any, Optional

from dsl.classes import State, RuntimeExpressionArg
from dsl.exceptions import (
    DSLValidationError,
)
from dsl.models import Task, RuntimeExpression
from utils.io_transformations import resolve_task_parameters
from utils.schema_validation import validate_schema

default_logger = logging.getLogger(__name__)


def handle_task_condition(
    ref: str, task: Task, state: State, logger: logging.Logger = default_logger
) -> bool:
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
    if task.if_ is None:
        logger.info("No condition defined to handle for task, defaulting to True.")
        return True
    resolved_input = resolve_task_parameters(task.if_, state.variables)
    return bool(resolved_input)


def handle_task_import(
    ref: str, task: Task, state: State, logger: logging.Logger = default_logger
) -> None:
    """Handles the import of a task.
    [raw input] -> [input.schema] -> [validated input]
    """
    if not task.input:
        return
    try:
        # validate raw_input against task.input.schema_
        validate_schema(state.raw_input, task.input.schema_)
    except Exception as e:
        logger.error(f"Task input schema validation failed for {ref}: {e}")
        raise DSLValidationError(str(e))


def handle_task_input(
    ref: str, task: Task, state: State, logger: logging.Logger = default_logger
) -> None:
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
        logger.warning(
            "No input defined to handle for task, defaulting to identity expression."
        )
        state.input = state.raw_input
        return

    if task.input.from_ is None:
        logger.warning(
            "No input definition provided, defaulting to identity expression."
        )
        state.input = state.raw_input
        return

    resolved_input = resolve_task_parameters(task.input.from_, state.variables)
    state.input = (
        resolved_input
        if isinstance(task.input.from_, RuntimeExpression)
        else (state.input | resolved_input)
    )


def handle_task_output(
    ref: str,
    task: Task,
    state: State,
    result: Optional[Any] = None,
    logger: logging.Logger = default_logger,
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
        logger.warning(
            "No result or output defined to handle for task, defaulting to identity expression."
        )
        state.output = state.raw_output
        return

    if task.output.as_ is None:
        logger.warning(
            "No output definition provided, defaulting to identity expression."
        )
        state.output = state.raw_output
        return

    output_state = State(
        variables=(state.variables | result) if isinstance(result, dict) else result
    )

    resolved_output = resolve_task_parameters(task.output.as_, output_state.variables)
    state.output = (
        resolved_output
        if isinstance(task.output.as_, RuntimeExpression)
        else (state.output | resolved_output)
    )

    # validate $output against task.output.schema_
    validate_schema(state.output, task.output.schema_)


def handle_task_export(
    ref: str,
    task: Task,
    state: State,
    result: Optional[Any] = None,
    logger: logging.Logger = default_logger,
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

    if task.export.as_ is None:
        logger.warning("No export definition provided, skipping export handling.")
        return

    output_state = State(
        variables=(state.variables | state.output)
        if isinstance(state.output, dict)
        else state.output
    )

    resolved_context = resolve_task_parameters(task.export.as_, output_state.variables)
    state.context = (
        resolved_context
        if isinstance(task.export.as_, RuntimeExpression)
        else (state.context | resolved_context)
    )

    try:
        # validate $context against task.export.schema_
        validate_schema(state.context, task.export.schema_)
    except Exception as e:
        logger.error(f"Task output schema validation failed for {ref}: {e}")
        raise DSLValidationError(str(e))
