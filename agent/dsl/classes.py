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

    CONTEXT = "context"
    INPUT = "input"
    OUTPUT = "output"
    SECRETS = "secrets"
    TASK = "task"
    WORKFLOW = "workflow"
    RUNTIME = "runtime"
    AUTHORIZATION = "authorization"
