from typing import Any

import pytest

from agent.utils.runtime_expression import evaluate_runtime_expression


@pytest.mark.parametrize(
    "expr, context, expected",
    [
        # happy path and hide runtime $args
        (
            "${ . }",
            {
                "name": "Alice",
                "color": "red",
                "$secrets": {"msgraph_client_secret": "MSGRAPH_CLIENT_SECRET"},
            },
            {"name": "Alice", "color": "red"},
        ),
        # happy path
        (
            "${ .name }",
            {
                "name": "Alice",
                "color": "red",
                "$secrets": {"msgraph_client_secret": "MSGRAPH_CLIENT_SECRET"},
            },
            "Alice",
        ),
        # query runtime $args
        (
            "${ $context }",
            {},
            None,
        ),
        # handle non-dict context
        (
            "${ . }",
            "raw http response here",
            "raw http response here",
        ),
        (
            "${ . }",
            b"raw http response here",
            b"raw http response here",
        ),
        (
            "${ . }",
            [1, 2, 3],
            [1, 2, 3],
        ),
        (
            "${ .[0] }",
            [1, 2, 3],
            1,
        ),
        # handle nonexistent keys
        (
            "${ .age }",
            {
                "name": "Alice",
                "color": "red",
                "$secrets": {"msgraph_client_secret": "MSGRAPH_CLIENT_SECRET"},
            },
            None,
        ),
        # handle jq functions / operations
        (
            "${ .name | length }",
            {
                "name": "Alice",
                "color": "red",
                "$secrets": {"msgraph_client_secret": "MSGRAPH_CLIENT_SECRET"},
            },
            5,
        ),
        (
            '${ .pets + [{"id": 2}] }',
            {"pets": [{"id": 1}]},
            [{"id": 1}, {"id": 2}],
        ),
        (
            "${ .totalPurchases > 10000 }",
            {"totalPurchases": 50000},
            True,
        ),
        (
            "${ .totalPurchases > 10000 }",
            {},
            False,
        ),
        # handle special args
        (
            "${ $index }",
            {"$index": 0, "$context": {}},
            0,
        ),
        (
            "${ $number }",
            {"$number": 1, "$context": {}},
            1,
        ),
        (
            "${ . }",
            {"$number": 1, "$context": {}},
            {"$number": 1},
        ),
    ],
)
def test_evaluate_runtime_expression(expr: str, context: dict, expected: Any):
    assert evaluate_runtime_expression(expr, context) == expected
