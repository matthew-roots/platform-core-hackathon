from .base import ServerlessWorkflowModel

from .models import RunTaskConfiguration, Input, Output


class CustomFunction(ServerlessWorkflowModel):
    """
    Defines a custom function
    https://github.com/serverlessworkflow/specification/blob/main/dsl.md#creating-a-custom-function
    """

    input: Input
    output: Output
    run: RunTaskConfiguration


__all__ = ["CustomFunction"]
