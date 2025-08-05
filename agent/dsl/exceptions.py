class FlowDirectiveContinue(Exception):
    """Instructs the workflow to proceed with the next task in line.
    This action may conclude the execution of a particular workflow or
    branch if there are not task defined after the continue one."""

    pass


class FlowDirectiveExit(Exception):
    """Completes the current scope's execution, potentially terminating the
    entire workflow if the current task resides within the main do scope."""

    pass


class FlowDirectiveEnd(Exception):
    """Provides a graceful conclusion to the workflow execution, signaling
    its completion explicitly."""

    pass


class FlowDirectiveGoto(Exception):
    """Continues the workflow at the task with the specified name."""

    def __init__(self, name: str):
        super().__init__(name)
        self.directive = name
