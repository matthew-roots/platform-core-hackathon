import json
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Optional

from .models import Workflow


@dataclass
class DSLInput:
    workflow: Workflow
    variables: dict[str, Any] = field(default_factory=dict)


@dataclass
class State:
    variables: dict[str, Any] = field(default_factory=dict)

    def __post_init__(self):
        if not isinstance(self.variables, dict):
            return
        self.variables = {
            arg.value: {} for arg in RuntimeExpressionArg
        } | self.variables

    def update(self, variables: dict) -> None:
        self.variables.update(variables)

    def clear_raw_values(self) -> None:
        self.variables = {
            k: v
            for k, v in self.variables.items()
            if k in {arg.value for arg in RuntimeExpressionArg}
        }

    def clear_arg(self, arg: str) -> None:
        if arg in self.variables and arg in RuntimeExpressionArg:
            self.variables[arg] = {}

    def pop_arg(self, arg: str) -> dict:
        result = {}
        if arg in self.variables and arg in RuntimeExpressionArg:
            result = self.variables.pop(arg)
            self.__set_arg_value(arg, {})
        return result

    def __get_raw_values(self) -> dict:
        return dict(
            filter(
                lambda item: item[0] not in {arg.value for arg in RuntimeExpressionArg},
                self.variables.items(),
            )
        )

    def __get_arg_values(self) -> dict:
        return dict(
            filter(
                lambda item: item[0] in {arg.value for arg in RuntimeExpressionArg},
                self.variables.items(),
            )
        )

    def __set_raw_value(self, value: dict) -> None:
        self.variables = value | self.__get_arg_values()

    def __set_arg_value(self, arg: str, value: dict) -> None:
        self.variables[arg] = {}
        if not isinstance(value, dict):
            raise TypeError(f"Expected a dictionary for {arg}")
        self.variables[arg] = value

    @property
    def raw_input(self) -> dict:
        return self.__get_raw_values()

    @raw_input.setter
    def raw_input(self, value: dict) -> None:
        self.__set_raw_value(value)

    @property
    def raw_output(self) -> dict:
        return self.__get_raw_values()

    @raw_output.setter
    def raw_output(self, value: dict) -> None:
        self.__set_raw_value(value)

    @property
    def context(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.CONTEXT.value, {})

    @context.setter
    def context(self, value: dict) -> None:
        self.__set_arg_value(RuntimeExpressionArg.CONTEXT.value, value)

    @property
    def input(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.INPUT.value, {})

    @input.setter
    def input(self, value: dict) -> None:
        self.__set_arg_value(RuntimeExpressionArg.INPUT.value, value)

    @property
    def output(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.OUTPUT.value, {})

    @output.setter
    def output(self, value: dict) -> None:
        self.__set_arg_value(RuntimeExpressionArg.OUTPUT.value, value)

    @property
    def secrets(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.SECRETS.value, {})

    @secrets.setter
    def secrets(self, value: dict) -> None:
        self.__set_arg_value(RuntimeExpressionArg.SECRETS.value, value)

    @property
    def error(self) -> Optional[str | dict]:
        return self.variables.get("$error")

    @property
    def error_message(self) -> Optional[str]:
        if self.error is None:
            return
        return self.error if isinstance(self.error, str) else json.dumps(self.error)

    @error.setter
    def error(self, value: str | dict) -> None:
        self.variables["$error"] = value

    @property
    def execution(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.EXECUTION.value, {})

    @execution.setter
    def execution(self, value: dict) -> None:
        self.__set_arg_value(RuntimeExpressionArg.EXECUTION.value, value)


class RuntimeExpressionArg(str, Enum):
    """Represents different runtime expression arguments"""

    CONTEXT = "$context"  # The workflow's context data.
    INPUT = "$input"  # The task's transformed input.
    OUTPUT = "$output"  # The task's transformed output.
    SECRETS = "$secrets"  # A key/value map of the workflow secrets. To avoid unintentional bleeding, secrets can only be used in the input.from runtime expression.
    EXECUTION = "$execution"  # Execution metadata (flowId, organizationId, configurationId, executedAt)
    # descriptors
    TASK = "$task"  #  [taskDescriptor] Describes the current task.
    WORKFLOW = "$workflow"  # [workflowDescriptor] Describes the current workflow.
    RUNTIME = "$runtime"  # [runtimeDescriptor] Describes the runtime.
    AUTHORIZATION = "$authorization"  # [authorizationDescriptor] Describes the resolved authorization, as defined by the task's authentication, if any.
