from typing import Optional, Union, Dict, Any

from pydantic import Field

from .base import ServerlessWorkflowModel, RuntimeExpression
from .duration import Duration


# Retry Policy Models
class ConstantBackoff(ServerlessWorkflowModel):
    """Constant backoff definition"""

    constant: Dict[str, Any] = Field(
        ..., description="The definition of the constant backoff to use"
    )


class ExponentialBackoff(ServerlessWorkflowModel):
    """Exponential backoff definition"""

    exponential: Dict[str, Any] = Field(
        ..., description="The definition of the exponential backoff to use"
    )


class LinearBackoff(ServerlessWorkflowModel):
    """Linear backoff definition"""

    linear: Dict[str, Any] = Field(
        ..., description="The definition of the linear backoff to use"
    )


RetryBackoff = Union[ConstantBackoff, ExponentialBackoff, LinearBackoff]


class RetryLimitAttempt(ServerlessWorkflowModel):
    """Retry attempt limit"""

    count: Optional[int] = Field(
        None, description="The maximum amount of retry attempts, if any"
    )
    duration: Optional[Duration] = Field(
        None, description="The maximum duration for each retry attempt"
    )


class RetryLimit(ServerlessWorkflowModel):
    """Retry limit configuration"""

    attempt: Optional[RetryLimitAttempt] = Field(
        None, description="Attempt-based retry limits"
    )
    duration: Optional[Duration] = Field(
        None, description="The duration limit, if any, for all retry attempts"
    )


class RetryPolicyJitter(ServerlessWorkflowModel):
    """Retry policy jitter configuration"""

    from_: Duration = Field(
        ..., alias="from", description="The minimum duration of the jitter range"
    )
    to: Duration = Field(..., description="The maximum duration of the jitter range")


class RetryPolicy(ServerlessWorkflowModel):
    """Retry policy definition"""

    when: Optional[RuntimeExpression] = Field(
        None,
        description="A runtime expression used to determine whether or not to retry running the task",
    )
    except_when: Optional[RuntimeExpression] = Field(
        None,
        alias="exceptWhen",
        description="A runtime expression used to determine whether or not to retry running the task",
    )
    delay: Optional[Duration] = Field(
        None, description="The duration to wait between retry attempts"
    )
    backoff: Optional[RetryBackoff] = Field(
        None, description="The retry duration backoff"
    )
    limit: Optional[RetryLimit] = Field(None, description="The retry limit, if any")
    jitter: Optional[RetryPolicyJitter] = Field(
        None,
        description="The parameters that control the randomness or variability of the delay between retry attempts",
    )
