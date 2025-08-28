import json
import re
from functools import partial
from typing import Any, Optional

import jq

# Regex to match ${ .inputs.name }-like placeholders
JQ_REGEX_PATTERN = re.compile(r"^\$\{\s*(.*?)\s*\}$")
JQ_BODY_REGEX_PATTERN = re.compile(r"^\$\{\s*(.*?)\s*\}")
JQ_CONTEXT_REGEX_PATTERN = re.compile(r"^\$\{\s*?")
ADD_SYMBOLIC_BINDING_EXPR = (
    '."$context" as $context | ."$input" as $input | '
    '."$output" as $output | ."$secrets" as $secrets | '
    '."$task" as $task | ."$workflow" as $workflow | '
    '."$runtime" as $runtime | ."$authorization" as $authorization | '
)
DEL_SYMBOLIC_BINDING_EXPR = (
    'del(."$context" , ."$input", ."$output", ."$secrets", '
    '."$task", ."$workflow", ."$runtime", ."$authorization") | '
)


def generate_symbolic_binding_expr(context: dict) -> str:
    expr = ADD_SYMBOLIC_BINDING_EXPR
    if not context:
        return expr
    reserved_keys = {
        "$context",
        "$input",
        "$output",
        "$secrets",
        "$task",
        "$workflow",
        "$runtime",
        "$authorization",
    }
    target_keys = filter(
        lambda k: k.startswith("$") and k not in reserved_keys,
        context.keys(),
    )
    for key in target_keys:
        expr += f'."{key}" as {key} | '
    return expr


def jqreplacer(expression: re.Match | str, context: dict = None) -> Optional[Any]:
    if context is None:
        context = {}
    if isinstance(expression, str):
        temp = re.match(JQ_REGEX_PATTERN, expression)
        expression = temp if temp is not None else expression
    expr = expression.group(1) if isinstance(expression, re.Match) else expression
    expr = expr.strip()
    try:
        # Enrich the expression with context to ${RuntimeExpressionArg}
        enrichment_expr = (
            (
                generate_symbolic_binding_expr(context)
                if "$" in expr
                else DEL_SYMBOLIC_BINDING_EXPR
            )
            if isinstance(context, dict)
            else ""
        )
        expr = enrichment_expr + expr
        query = jq.compile(expr).input_value(context)
        return json.dumps(query.first())  # use jq to evaluate the expression
    except Exception:
        return (
            expression.group(0) if isinstance(expression, re.Match) else expression
        )  # fallback: return original if path fails


def evaluate_runtime_expression(text: str, context: dict = None) -> Optional[Any]:
    if (text in {"${ . }", "${.}"}) and not isinstance(context, dict):
        return context
    if context is None:
        context = {}
    fn = partial(jqreplacer, context=context)
    result = JQ_REGEX_PATTERN.sub(fn, text)
    try:
        return json.loads(result)
    except json.JSONDecodeError:
        return result
