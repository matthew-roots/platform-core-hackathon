from temporalio.exceptions import ApplicationError


# Flow Directives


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


class DSLBaseError(Exception):
    """Base class for all DSL-related errors."""

    status_code: int

    def __init__(self, *args):
        super().__init__(*args)


# Serverless Workflow Errors
class DSLConfigurationError(DSLBaseError):
    """Errors resulting from incorrect or invalid configuration settings,
    such as missing or misconfigured environment variables,
    incorrect parameter values, or configuration file errors.

    https://serverlessworkflow.io/spec/1.0.0/errors/configuration
    """

    status_code: int = 400


class DSLValidationError(DSLBaseError):
    """Errors arising from validation processes, such as validation of input data,
    schema validation failures, or validation constraints not being met.

    These errors indicate that the provided data or configuration does not adhere
    to the expected format or requirements specified by the workflow.

    https://serverlessworkflow.io/spec/1.0.0/errors/validation
    """

    status_code: int = 400


class DSLExpressionError(DSLBaseError):
    """Errors occurring during the evaluation of runtime expressions,
    such as invalid syntax or unsupported operations.

    https://serverlessworkflow.io/spec/1.0.0/errors/expression
    """

    status_code: int = 400


class DSLAuthenticationError(DSLBaseError):
    """Errors related to authentication failures.

    https://serverlessworkflow.io/spec/1.0.0/errors/authentication
    """

    status_code: int = 401


class DSLAuthorizationError(DSLBaseError):
    """Errors related to unauthorized access attempts or insufficient
    permissions to perform certain actions within the workflow.

    https://serverlessworkflow.io/spec/1.0.0/errors/authorization
    """

    status_code: int = 403


class DSLTimeoutError(DSLBaseError):
    """Errors caused by timeouts during the execution of tasks
    or during interactions with external services.

    https://serverlessworkflow.io/spec/1.0.0/errors/timeout
    """

    status_code: int = 408


class DSLCommunicationError(DSLBaseError):
    """Errors encountered while communicating with external services,
    including network errors, service unavailable, or invalid responses.

    https://serverlessworkflow.io/spec/1.0.0/errors/communication
    """

    status_code: int = 500


class DSLRuntimeError(DSLBaseError):
    """Errors occurring during the runtime execution of a workflow,
    ncluding unexpected exceptions, errors related to resource allocation,
    or failures in handling workflow tasks.

    These errors typically occur during the actual execution of workflow
    components and may require runtime-specific handling and resolution strategies.

    https://serverlessworkflow.io/spec/1.0.0/errors/runtime
    """

    status_code: int = 500


# Temporal Errors
class WorkflowNotFoundError(ApplicationError):
    """Raised when a workflow is not found."""

    def __init__(self, namespace: str, workflow: str, version: str):
        message = f"Workflow '{workflow}' version '{version}' in namespace '{namespace}' not found."
        super().__init__(message=message, non_retryable=True)
