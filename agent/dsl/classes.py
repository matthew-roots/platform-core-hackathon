from dataclasses import dataclass, field
from enum import Enum
from typing import Dict, Any

from .models import Workflow


@dataclass
class DSLInput:
    workflow: Workflow
    variables: Dict[str, Any] = field(default_factory=dict)


@dataclass
class State:
    variables: Dict[str, Any] = field(default_factory=dict)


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
