import re
from functools import partial
from typing import Any, Optional, Union

import jq

# Regex to match ${ .inputs.name }-like placeholders
JQ_REGEX_PATTERN = re.compile(r"\$\{\s*(.*?)\s*\}")


def jqreplacer(expression: Union[re.Match, str], context: dict = None) -> Optional[Any]:
    if context is None:
        context = {}
    if isinstance(expression, str):
        expression = re.match(JQ_REGEX_PATTERN, expression)
    expr = expression.group(1).lstrip(".")  # remove leading dot
    try:
        return str(jq.first(f".{expr}", context))  # use jq to evaluate the expression
    except Exception:
        return expression.group(0)  # fallback: return original if path fails


def evaluate_runtime_expression(text: str, context: dict = None) -> Optional[Any]:
    if context is None:
        context = {}
    fn = partial(jqreplacer, context=context)
    result = JQ_REGEX_PATTERN.sub(fn, text)
    return result
