from dataclasses import dataclass, field
from enum import Enum
from typing import Any

from .models import Workflow


@dataclass
class DSLInput:
    workflow: Workflow
    variables: dict[str, Any] = field(default_factory=dict)


@dataclass
class State:
    variables: dict[str, Any] = field(default_factory=dict)

    @property
    def context(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.CONTEXT, {})

    @context.setter
    def context(self, value: dict) -> None:
        arg = RuntimeExpressionArg.CONTEXT
        if not isinstance(value, dict):
            raise TypeError(f"Expected a dictionary for {arg}")
        self.variables[arg] = value

    @property
    def input(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.INPUT, {})

    @input.setter
    def input(self, value: dict) -> None:
        arg = RuntimeExpressionArg.INPUT
        if not isinstance(value, dict):
            raise TypeError(f"Expected a dictionary for {arg}")
        self.variables[arg] = value

    @property
    def output(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.OUTPUT, {})

    @output.setter
    def output(self, value: dict) -> None:
        arg = RuntimeExpressionArg.OUTPUT
        if not isinstance(value, dict):
            raise TypeError(f"Expected a dictionary for {arg}")
        self.variables[arg] = value

    @property
    def secrets(self) -> dict:
        return self.variables.get(RuntimeExpressionArg.SECRETS, {})

    @secrets.setter
    def secrets(self, value: dict) -> None:
        arg = RuntimeExpressionArg.SECRETS
        if not isinstance(value, dict):
            raise TypeError(f"Expected a dictionary for {arg}")
        self.variables[arg] = value


class RuntimeExpressionArg(str, Enum):
    """Represents different runtime expression arguments"""

    CONTEXT = "$context"  # The workflow's context data.
    INPUT = "$input"  # The task's transformed input.
    OUTPUT = "$output"  # The task's transformed output.
    SECRETS = "$secrets"  # A key/value map of the workflow secrets. To avoid unintentional bleeding, secrets can only be used in the input.from runtime expression.
    # descriptors
    TASK = "$task"  #  [taskDescriptor] Describes the current task.
    WORKFLOW = "$workflow"  # [workflowDescriptor] Describes the current workflow.
    RUNTIME = "$runtime"  # [runtimeDescriptor] Describes the runtime.
    AUTHORIZATION = "$authorization"  # [authorizationDescriptor] Describes the resolved authorization, as defined by the task's authentication, if any.
