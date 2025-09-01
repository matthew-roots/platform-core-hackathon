import aiohttp
import jsonschema.exceptions
import jsonschema.validators

from dsl.exceptions import DSLValidationError
from dsl.models import Schema


async def get_json_schema(version: str) -> dict:
    url = f"https://serverlessworkflow.io/schemas/{version}/workflow.json"
    async with aiohttp.ClientSession() as session:
        async with session.get(url) as response:
            response.raise_for_status()
            json_response = await response.json()
    return json_response


async def validate_workflow(
    workflow: dict, schema: dict = None, version: str = None
) -> None:
    if schema is None:
        if version is None:
            raise ValueError("Either schema or version must be provided.")
        schema = await get_json_schema(version)
    try:
        jsonschema.validators.validate(workflow, schema)
    except jsonschema.exceptions.ValidationError as e:
        raise DSLValidationError(e)


def validate_and_raise(target: dict, schema: dict):
    try:
        jsonschema.validators.validate(target, schema)
    except jsonschema.exceptions.ValidationError as e:
        raise DSLValidationError(e)


def validate_schema(target: dict, schema: Schema):
    if schema and schema.format.lower() == "json":
        validate_and_raise(target, schema.document)
