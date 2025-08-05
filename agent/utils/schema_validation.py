import aiohttp
from jsonschema.validators import validate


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
    validate(workflow, schema)
