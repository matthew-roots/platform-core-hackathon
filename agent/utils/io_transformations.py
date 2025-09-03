from typing import Any

from dsl.models import RuntimeExpression
from .runtime_expression import evaluate_runtime_expression


def resolve_task_parameters(
    parameters: dict | RuntimeExpression, variables: dict
) -> Any:
    """
    Helper function to resolve task parameters.
    """
    if isinstance(parameters, RuntimeExpression):
        return evaluate_runtime_expression(parameters, variables)

    # TODO: resolve expressions with greater depth
    raw_output = {}
    for key, value in parameters.items():
        if isinstance(value, RuntimeExpression):
            jq_result = evaluate_runtime_expression(value, variables)
            raw_output[key] = jq_result
        elif isinstance(value, dict):
            resolved_value = {
                k: evaluate_runtime_expression(v, variables)
                if isinstance(v, RuntimeExpression)
                else v
                for k, v in value.items()
            }
            raw_output[key] = resolved_value
        elif isinstance(value, list):
            resolved_value = [
                evaluate_runtime_expression(item, variables)
                if isinstance(item, RuntimeExpression)
                else item
                for item in value
            ]
            raw_output[key] = resolved_value
        else:
            raw_output[key] = value
    return raw_output
