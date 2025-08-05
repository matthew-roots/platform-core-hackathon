from agent.dsl.exceptions import (
    FlowDirectiveContinue,
    FlowDirectiveExit,
    FlowDirectiveEnd,
    FlowDirectiveGoto,
)
from agent.dsl.models import FlowDirectiveEnum


def raise_directive(directive: str) -> None:
    if directive == FlowDirectiveEnum.CONTINUE:
        raise FlowDirectiveContinue
    elif directive == FlowDirectiveEnum.EXIT:
        raise FlowDirectiveExit
    elif directive == FlowDirectiveEnum.END:
        raise FlowDirectiveEnd
    else:
        raise FlowDirectiveGoto(directive)
