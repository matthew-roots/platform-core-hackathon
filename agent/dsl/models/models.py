"""
Pydantic models for Serverless Workflow DSL v1.0.0
Generated from: https://serverlessworkflow.io/schemas/1.0.0/workflow.yaml
"""

from typing import Dict, List, Optional, Union, Any, Literal

from pydantic import Field, field_validator, model_validator

from .base import ServerlessWorkflowModel, RuntimeExpression, UriTemplate
from .literals import (
    HttpMethod,
    HttpOutput,
    FlowDirectiveEnum,
    AsyncApiProtocol,
    ExtensionTarget,
    ListenReadType,
    ProcessReturnType,
)
from .auth import ReferenceableAuthenticationPolicy, AuthenticationPolicy
from .container import Container
from .document import Document
from .duration import Duration
from .error import Error, ErrorFilter
from .event import (
    AnyEventConsumptionStrategy,  # noqa
    EventProperties,
    EventConsumptionStrategy,
)
from .retry import RetryPolicy
from .subflow import SubflowConfiguration
from .timeout import Timeout


class HttpRequest(ServerlessWorkflowModel):
    method: HttpMethod
    uri: str
    headers: Optional[Dict[str, str]]

    @field_validator("method", mode="before")
    def validate_method(cls, method) -> HttpMethod:
        return HttpMethod(method.upper())


class HttpResponse(ServerlessWorkflowModel):
    request: HttpRequest
    status_code: int = Field(..., alias="statusCode")
    headers: Optional[Dict[str, str]]
    content: Optional[Any]


# Endpoint Models
class EndpointConfiguration(ServerlessWorkflowModel):
    """Endpoint configuration"""

    uri: Union[UriTemplate, RuntimeExpression] = Field(
        ..., description="The endpoint's URI"
    )
    authentication: Optional[ReferenceableAuthenticationPolicy] = Field(
        None, description="The authentication policy to use"
    )


Endpoint = Union[RuntimeExpression, UriTemplate, EndpointConfiguration]


# External Resource Models
class ExternalResource(ServerlessWorkflowModel):
    """External resource definition"""

    name: Optional[str] = Field(
        None, description="The name of the external resource, if any"
    )
    endpoint: Endpoint = Field(..., description="The endpoint of the external resource")


# Schema Models
class SchemaInline(ServerlessWorkflowModel):
    """Inline schema definition"""

    format: str = Field("json", description="The schema's format. Defaults to 'json'")
    document: Any = Field(..., description="The schema's inline definition")


class SchemaExternal(ServerlessWorkflowModel):
    """External schema definition"""

    format: str = Field("json", description="The schema's format. Defaults to 'json'")
    resource: ExternalResource = Field(
        ..., description="The schema's external resource"
    )


Schema = Union[SchemaInline, SchemaExternal]


# Input/Output/Export Models
class Input(ServerlessWorkflowModel):
    """Input configuration"""

    schema_: Optional[Schema] = Field(
        None,
        alias="schema",
        description="The schema used to describe and validate the input",
    )
    from_: Optional[Union[RuntimeExpression, Dict[str, Any]]] = Field(
        None,
        alias="from",
        description="A runtime expression used to mutate and/or filter the input",
    )


class Output(ServerlessWorkflowModel):
    """Output configuration"""

    schema_: Optional[Schema] = Field(
        None,
        alias="schema",
        description="The schema used to describe and validate the output",
    )
    as_: Optional[Union[RuntimeExpression, Dict[str, Any]]] = Field(
        None,
        alias="as",
        description="A runtime expression used to mutate and/or filter the output",
    )


class Export(ServerlessWorkflowModel):
    """Export configuration"""

    schema_: Optional[Schema] = Field(
        None,
        alias="schema",
        description="The schema used to describe and validate the workflow context",
    )
    as_: Optional[Union[RuntimeExpression, Dict[str, Any]]] = Field(
        None,
        alias="as",
        description="A runtime expression used to export the output data to the context",
    )


# AsyncAPI Models
class AsyncApiServer(ServerlessWorkflowModel):
    """AsyncAPI server configuration"""

    name: str = Field(..., description="The target server's name")
    variables: Optional[Dict[str, Any]] = Field(
        None, description="The target server's variables, if any"
    )


class AsyncApiOutboundMessage(ServerlessWorkflowModel):
    """AsyncAPI outbound message configuration"""

    payload: Optional[Dict[str, Any]] = Field(
        None, description="The message's payload, if any"
    )
    headers: Optional[Dict[str, Any]] = Field(
        None, description="The message's headers, if any"
    )


class AsyncApiInboundMessage(AsyncApiOutboundMessage):
    """AsyncAPI inbound message configuration"""

    correlation_id: Optional[str] = Field(
        None, alias="correlationId", description="The message's correlation id, if any"
    )


class AsyncApiMessageConsumptionPolicyAmount(ServerlessWorkflowModel):
    """Amount-based message consumption policy"""

    amount: int = Field(
        ...,
        description="The amount of (filtered) messages to consume before disposing of the subscription",
    )
    for_: Optional[Duration] = Field(
        None,
        alias="for",
        description="Specifies the time period over which messages will be consumed",
    )


class AsyncApiMessageConsumptionPolicyWhile(ServerlessWorkflowModel):
    """While-based message consumption policy"""

    while_: RuntimeExpression = Field(
        ...,
        alias="while",
        description="A runtime expression evaluated after each consumed message",
    )
    for_: Optional[Duration] = Field(
        None,
        alias="for",
        description="Specifies the time period over which messages will be consumed",
    )


class AsyncApiMessageConsumptionPolicyUntil(ServerlessWorkflowModel):
    """Until-based message consumption policy"""

    until: RuntimeExpression = Field(
        ..., description="A runtime expression evaluated before each consumed message"
    )
    for_: Optional[Duration] = Field(
        None,
        alias="for",
        description="Specifies the time period over which messages will be consumed",
    )


AsyncApiMessageConsumptionPolicy = Union[
    AsyncApiMessageConsumptionPolicyAmount,
    AsyncApiMessageConsumptionPolicyWhile,
    AsyncApiMessageConsumptionPolicyUntil,
]


class SubscriptionIterator(ServerlessWorkflowModel):
    """Subscription iterator configuration"""

    item: str = Field(
        "item",
        description="The name of the variable used to store the current item being enumerated",
    )
    at: str = Field(
        "index",
        description="The name of the variable used to store the index of the current item being enumerated",
    )
    do: "TaskList" = Field(
        ..., description="The tasks to perform for each consumed item"
    )
    output: Optional[Output] = Field(
        None,
        description="Used to customize the item's output and to document its schema",
    )
    export: Optional[Export] = Field(
        None, description="Used to customize the content of the workflow context"
    )


class AsyncApiSubscription(ServerlessWorkflowModel):
    """AsyncAPI subscription configuration"""

    filter: Optional[RuntimeExpression] = Field(
        None, description="A runtime expression used to filter consumed messages"
    )
    consume: AsyncApiMessageConsumptionPolicy = Field(
        ..., description="Message consumption policy"
    )
    foreach: Optional[SubscriptionIterator] = Field(
        None, description="Iterator for processing consumed messages"
    )


# Script Models
class InlineScript(ServerlessWorkflowModel):
    """Inline script definition"""

    code: str = Field(..., description="The script's code")


class ExternalScript(ServerlessWorkflowModel):
    """External script definition"""

    source: ExternalResource = Field(..., description="The script's resource")


class Script(ServerlessWorkflowModel):
    """Script configuration"""

    language: str = Field(..., description="The language of the script to run")
    arguments: Optional[Dict[str, Any]] = Field(
        None, description="Arguments to use when running the script"
    )
    environment: Optional[Dict[str, Any]] = Field(
        None, description="Environment variables to use when running the script"
    )

    # Either inline or external
    code: Optional[str] = Field(None, description="The script's code")
    source: Optional[ExternalResource] = Field(
        None, description="The script's resource"
    )

    @field_validator("language")
    @classmethod
    def validate_language(cls, language: str) -> str:
        if language not in {"js", "python"}:
            raise ValueError("Invalid script language")
        return language

    @model_validator(mode="before")
    @classmethod
    def check_one_of_present(cls, data: Any) -> Any:
        one_of_fields = {"code", "source"}
        if not any(field in data for field in one_of_fields):
            raise ValueError(
                f"One of the following fields must be present: {one_of_fields}"
            )
        return data


# Shell Models
class Shell(ServerlessWorkflowModel):
    """Shell command configuration"""

    command: str = Field(..., description="The shell command to run")
    arguments: Optional[Dict[str, Any]] = Field(
        None, description="Arguments of the shell command"
    )
    environment: Optional[Dict[str, Any]] = Field(
        None, description="Environment variables to use"
    )


# Process Result Model
class ProcessResult(ServerlessWorkflowModel):
    """Process execution result"""

    code: int = Field(..., description="The process's exit code")
    stdout: str = Field(..., description="The content of the process's STDOUT")
    stderr: str = Field(..., description="The content of the process's STDERR")


# Extension Models
class Extension(ServerlessWorkflowModel):
    """Extension definition"""

    extend: ExtensionTarget = Field(..., description="The type of task to extend")
    when: Optional[RuntimeExpression] = Field(
        None,
        description="A runtime expression used to determine whether the extension should apply",
    )
    before: Optional["TaskList"] = Field(
        None, description="The task(s) to execute before the extended task"
    )
    after: Optional["TaskList"] = Field(
        None, description="The task(s) to execute after the extended task"
    )


# Catalog Models
class Catalog(ServerlessWorkflowModel):
    """Resource catalog definition"""

    endpoint: Endpoint = Field(
        ..., description="The root URL where the catalog is hosted"
    )


# Task Base Model
class TaskBase(ServerlessWorkflowModel):
    """Base class for all tasks"""

    if_: Optional[RuntimeExpression] = Field(
        None,
        alias="if",
        description="A runtime expression used to determine whether the task should be run",
    )
    input: Optional[Input] = Field(None, description="Configure the task's input")
    output: Optional[Output] = Field(None, description="Configure the task's output")
    export: Optional[Export] = Field(None, description="Export task output to context")
    timeout: Optional[Union[Timeout, str]] = Field(
        None, description="The task's timeout configuration"
    )
    then: Optional[Union[FlowDirectiveEnum, str]] = Field(
        None, description="The flow directive to be performed upon completion"
    )
    metadata: Optional[Dict[str, Any]] = Field(
        None, description="Additional information about the task"
    )


# Forward declarations for Task types
TaskList = List[Dict[str, "Task"]]


# Call Task Models
class AsyncApiArguments(ServerlessWorkflowModel):
    """AsyncAPI call arguments"""

    document: ExternalResource = Field(
        ..., description="The document that defines the AsyncAPI operation to call"
    )
    channel: Optional[str] = Field(
        None, description="The name of the channel on which to perform the operation"
    )
    operation: Optional[str] = Field(
        None, description="A reference to the AsyncAPI operation to call"
    )
    server: Optional[AsyncApiServer] = Field(
        None, description="Server configuration for the AsyncAPI operation"
    )
    protocol: Optional[AsyncApiProtocol] = Field(
        None, description="The protocol to use to select the target server"
    )
    message: Optional[AsyncApiOutboundMessage] = Field(
        None, description="Message to publish using the target operation"
    )
    subscription: Optional[AsyncApiSubscription] = Field(
        None, description="Subscription configuration for consumed messages"
    )
    authentication: Optional[ReferenceableAuthenticationPolicy] = Field(
        None, description="Authentication policy to use"
    )


class GrpcService(ServerlessWorkflowModel):
    """GRPC service configuration"""

    name: str = Field(..., description="The name of the GRPC service to call")
    host: str = Field(..., description="The hostname of the GRPC service to call")
    port: Optional[int] = Field(
        None, ge=0, le=65535, description="The port number of the GRPC service to call"
    )
    authentication: Optional[ReferenceableAuthenticationPolicy] = Field(
        None, description="The endpoint's authentication policy"
    )


class GrpcArguments(ServerlessWorkflowModel):
    """GRPC call arguments"""

    proto: ExternalResource = Field(
        ..., description="The proto resource that describes the GRPC service to call"
    )
    service: GrpcService = Field(..., description="GRPC service configuration")
    method: str = Field(
        ..., description="The name of the method to call on the defined GRPC service"
    )
    arguments: Optional[Dict[str, Any]] = Field(
        None, description="The arguments to call the method with"
    )


class HttpArguments(ServerlessWorkflowModel):
    """HTTP call arguments"""

    method: str = Field(
        ..., description="The HTTP method of the HTTP request to perform"
    )
    endpoint: Endpoint = Field(
        ..., description="The HTTP endpoint to send the request to"
    )
    headers: Optional[Dict[str, Any]] = Field(
        None, description="Headers of the HTTP request to perform"
    )
    body: Optional[Any] = Field(
        None, description="The body of the HTTP request to perform"
    )
    query: Optional[Dict[str, Any]] = Field(
        None, description="Query parameters of the HTTP request to perform"
    )
    output: HttpOutput = Field(
        HttpOutput.CONTENT, description="The http call output format"
    )
    redirect: Optional[bool] = Field(
        None, description="Whether redirection status codes should be treated as errors"
    )


class OpenApiArguments(ServerlessWorkflowModel):
    """OpenAPI call arguments"""

    document: ExternalResource = Field(
        ..., description="The document that defines the OpenAPI operation to call"
    )
    operation_id: str = Field(
        ..., alias="operationId", description="The id of the OpenAPI operation to call"
    )
    parameters: Optional[Dict[str, Any]] = Field(
        None, description="Parameters of the OpenAPI operation to call"
    )
    authentication: Optional[ReferenceableAuthenticationPolicy] = Field(
        None, description="Authentication policy to use"
    )
    output: HttpOutput = Field(
        HttpOutput.CONTENT, description="The http call output format"
    )
    redirect: Optional[bool] = Field(
        None, description="Whether redirection status codes should be treated as errors"
    )


class CallAsyncAPI(TaskBase):
    """AsyncAPI call task"""

    call: Literal["asyncapi"] = "asyncapi"
    with_: AsyncApiArguments = Field(
        ..., alias="with", description="The AsyncAPI call arguments"
    )


class CallGrpc(TaskBase):
    """GRPC call task"""

    call: Literal["grpc"] = "grpc"
    with_: GrpcArguments = Field(
        ..., alias="with", description="The GRPC call arguments"
    )


class CallHttp(TaskBase):
    """HTTP call task"""

    call: Literal["http"] = "http"
    with_: HttpArguments = Field(
        ..., alias="with", description="The HTTP call arguments"
    )


class CallOpenApi(TaskBase):
    """OpenAPI call task"""

    call: Literal["openapi"] = "openapi"
    with_: OpenApiArguments = Field(
        ..., alias="with", description="The OpenAPI call arguments"
    )


class CallFunction(TaskBase):
    """Function call task"""

    call: str = Field(..., description="The name of the function to call")
    with_: Optional[Dict[str, Any]] = Field(
        None, alias="with", description="Parameters to call the function with"
    )

    @field_validator("call")
    @classmethod
    def validate_call_not_reserved(cls, v):
        if v in ["asyncapi", "grpc", "http", "openapi"]:
            raise ValueError(f"call value '{v}' is reserved for specific call types")
        return v


CallTask = Union[CallAsyncAPI, CallGrpc, CallHttp, CallOpenApi, CallFunction]


# Other Task Models
class ForkTaskConfiguration(ServerlessWorkflowModel):
    """Fork task configuration"""

    branches: TaskList = Field(..., description="The branches to perform concurrently")
    compete: bool = Field(
        False, description="Whether concurrent tasks are racing against each other"
    )


class ForkTask(TaskBase):
    """Fork task for concurrent execution"""

    fork: ForkTaskConfiguration = Field(
        ..., description="The configuration of the branches to perform concurrently"
    )


class DoTask(TaskBase):
    """Do task for sequential execution"""

    do: TaskList = Field(
        ..., description="The configuration of the tasks to perform sequentially"
    )


class EmitEventDefinition(ServerlessWorkflowModel):
    """Event definition for emit task"""

    with_: EventProperties = Field(
        ..., alias="with", description="Defines the properties of event to emit"
    )

    class Config:
        extra = "allow"  # Allow additional properties


class EmitTaskConfiguration(ServerlessWorkflowModel):
    """Emit task configuration"""

    event: EmitEventDefinition = Field(
        ..., description="The definition of the event to emit"
    )


class EmitTask(TaskBase):
    """Emit task for publishing events"""

    emit: EmitTaskConfiguration = Field(
        ..., description="The configuration of an event's emission"
    )


class ForTaskConfiguration(ServerlessWorkflowModel):
    """For task configuration"""

    each: Optional[str] = Field(
        "item",
        description="The name of the variable used to store the current item being enumerated",
    )
    in_: RuntimeExpression = Field(
        ...,
        alias="in",
        description="A runtime expression used to get the collection to enumerate",
    )
    at: Optional[str] = Field(
        "index",
        description="The name of the variable used to store the index of the current item",
    )


class ForTask(TaskBase):
    """For task for iteration"""

    for_: ForTaskConfiguration = Field(
        ...,
        alias="for",
        description="The definition of the loop that iterates over a range of values",
    )
    while_: Optional[RuntimeExpression] = Field(
        None,
        alias="while",
        description="A runtime expression that represents the condition for iteration to continue",
    )
    do: TaskList = Field(..., description="Tasks to execute for each iteration")


class ListenTaskConfiguration(ServerlessWorkflowModel):
    """Listen task configuration"""

    to: EventConsumptionStrategy = Field(
        ..., description="Defines the event(s) to listen to"
    )
    read: ListenReadType = Field(
        ListenReadType.DATA,
        description="Specifies how events are read during the listen operation",
    )


class ListenTask(TaskBase):
    """Listen task for awaiting events"""

    listen: ListenTaskConfiguration = Field(
        ..., description="The configuration of the listener to use"
    )
    foreach: Optional[SubscriptionIterator] = Field(
        None, description="Configures the iterator for processing consumed event(s)"
    )


class RaiseTaskConfiguration(ServerlessWorkflowModel):
    """Raise task configuration"""

    error: Union[Error, str] = Field(..., description="The error to raise")


class RaiseTask(TaskBase):
    """Raise task for triggering errors"""

    raise_: RaiseTaskConfiguration = Field(
        ..., alias="raise", description="The definition of the error to raise"
    )


class RunContainer(ServerlessWorkflowModel):
    """Run container configuration"""

    container: Container = Field(
        ..., description="The configuration of the container to run"
    )


class RunScript(ServerlessWorkflowModel):
    """Run script configuration"""

    script: Script = Field(..., description="The configuration of the script to run")


class RunShell(ServerlessWorkflowModel):
    """Run shell configuration"""

    shell: Shell = Field(
        ..., description="The configuration of the shell command to run"
    )


class RunWorkflow(ServerlessWorkflowModel):
    """Run workflow configuration"""

    workflow: SubflowConfiguration = Field(
        ..., description="The configuration of the workflow to run"
    )


class RunTaskConfiguration(ServerlessWorkflowModel):
    """Run task configuration"""

    await_: bool = Field(
        True,
        alias="await",
        description="Whether to await the process completion before continuing",
    )
    return_: ProcessReturnType = Field(
        ProcessReturnType.STDOUT,
        alias="return",
        description="Configures the output of the process",
    )

    # One of these should be present
    container: Optional[Container] = Field(None, description="Container configuration")
    script: Optional[Script] = Field(None, description="Script configuration")
    shell: Optional[Shell] = Field(None, description="Shell configuration")
    workflow: Optional[SubflowConfiguration] = Field(
        None, description="Workflow configuration"
    )

    @model_validator(mode="before")
    @classmethod
    def check_one_of_present(cls, data: Any) -> Any:
        one_of_fields = {"container", "script", "shell", "workflow"}
        if not any(field in data for field in one_of_fields):
            raise ValueError(
                f"One of the following fields must be present: {one_of_fields}"
            )
        return data


class RunTask(TaskBase):
    """Run task for executing external processes"""

    run: RunTaskConfiguration = Field(
        ..., description="The configuration of the process to execute"
    )


class SetTask(TaskBase):
    """Set task for setting data"""

    set: Dict[str, Any] = Field(..., min_length=1, description="The data to set")


class SwitchCase(ServerlessWorkflowModel):
    """Switch case definition"""

    when: Optional[RuntimeExpression] = Field(
        None,
        description="A runtime expression used to determine whether the case matches",
    )
    then: Union[FlowDirectiveEnum, str] = Field(
        ..., description="The flow directive to execute when the case matches"
    )


class SwitchTask(TaskBase):
    """Switch task for conditional branching"""

    switch: List[Dict[str, SwitchCase]] = Field(
        ..., min_length=1, description="The definition of the switch to use"
    )


class TryTaskCatch(ServerlessWorkflowModel):
    """Try task catch configuration"""

    class CatchErrors(ServerlessWorkflowModel):
        """Catch errors configuration"""

        with_: Optional[ErrorFilter] = Field(
            None, alias="with", description="Static error filter"
        )

    errors: Optional[CatchErrors] = Field(None, description="Static error filter")
    as_: str = Field(
        "error",
        alias="as",
        description="The name of the runtime expression variable to save the error as",
    )
    when: Optional[RuntimeExpression] = Field(
        None,
        description="A runtime expression used to determine whether to catch the filtered error",
    )
    except_when: Optional[RuntimeExpression] = Field(
        None,
        alias="exceptWhen",
        description="A runtime expression used to determine whether not to catch the filtered error",
    )
    retry: Optional[Union[RetryPolicy, str]] = Field(
        None, description="The retry policy to use when catching errors"
    )
    do: Optional[TaskList] = Field(
        None, description="The task(s) to run when catching an error"
    )


class TryTask(TaskBase):
    """Try task for error handling"""

    try_: TaskList = Field(..., alias="try", description="The task(s) to perform")
    catch: TryTaskCatch = Field(
        ..., description="The object used to define the errors to catch"
    )


class WaitTask(TaskBase):
    """Wait task for delaying execution"""

    wait: Duration = Field(..., description="The amount of time to wait")


# Union of all task types
Task = Union[
    CallTask,
    ForkTask,
    DoTask,
    EmitTask,
    ForTask,
    ListenTask,
    RaiseTask,
    RunTask,
    SetTask,
    SwitchTask,
    TryTask,
    WaitTask,
]


# Use Models
class Use(ServerlessWorkflowModel):
    """Workflow reusable components"""

    authentications: Optional[Dict[str, AuthenticationPolicy]] = Field(
        None, description="The workflow's reusable authentication policies"
    )
    errors: Optional[Dict[str, Error]] = Field(
        None, description="The workflow's reusable errors"
    )
    extensions: Optional[List[Dict[str, Extension]]] = Field(
        None, description="The workflow's extensions"
    )
    functions: Optional[Dict[str, Task]] = Field(
        None, description="The workflow's reusable functions"
    )
    retries: Optional[Dict[str, RetryPolicy]] = Field(
        None, description="The workflow's reusable retry policies"
    )
    secrets: Optional[List[str]] = Field(
        None, description="The workflow's reusable secrets"
    )
    timeouts: Optional[Dict[str, Timeout]] = Field(
        None, description="The workflow's reusable timeouts"
    )
    catalogs: Optional[Dict[str, Catalog]] = Field(
        None, description="The workflow's reusable catalogs"
    )


# Schedule Models
class Schedule(ServerlessWorkflowModel):
    """Workflow schedule configuration"""

    every: Optional[Duration] = Field(
        None,
        description="The duration of the interval at which the workflow should be executed",
    )
    cron: Optional[str] = Field(None, description="Schedule using a cron expression")
    after: Optional[Duration] = Field(
        None,
        description="Delay duration that the workflow must wait before starting again after completion",
    )
    on: Optional[EventConsumptionStrategy] = Field(
        None, description="Events that trigger the workflow execution"
    )


# Main Workflow Model
class Workflow(ServerlessWorkflowModel):
    """Serverless Workflow DSL root model"""

    document: Document = Field(..., description="Documents the workflow")
    input: Optional[Input] = Field(None, description="Configures the workflow's input")
    use: Optional[Use] = Field(
        None, description="Defines the workflow's reusable components"
    )
    do: TaskList = Field(
        ..., description="Defines the task(s) the workflow must perform"
    )
    timeout: Optional[Union[Timeout, str]] = Field(
        None, description="The workflow's timeout configuration"
    )
    output: Optional[Output] = Field(
        None, description="Configures the workflow's output"
    )
    schedule: Optional[Schedule] = Field(None, description="Schedules the workflow")
