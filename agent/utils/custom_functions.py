import yaml
from pathlib import Path

from pydantic import ValidationError

from dsl.exceptions import DSLConfigurationError
from dsl.models import CallFunction, Task, AllTasks


async def load_local_custom_function(task: CallFunction) -> dict:
    """
    Loads a local custom function from the filesystem.
    """
    try:
        function_name, function_version = task.call.split(":")
    except ValueError:
        raise DSLConfigurationError(f"Invalid function call format for {task.call}")
    function_path = Path(f"functions/{function_name}/{function_version}/function.yaml")
    if not function_path.exists():
        raise DSLConfigurationError(f"Failed to load the custom function {task.call}")
    yaml_content = function_path.read_text()
    function_json = yaml.safe_load(yaml_content)
    return function_json


async def load_remote_custom_function(task: CallFunction) -> dict:
    """
    Loads a remote custom function defined in a remote repository.
    """
    raise NotImplementedError("Remote custom function loading not implemented yet.")


async def load_catalog_custom_function(task: CallFunction) -> dict:
    """
    Loads a custom function defined in the Serverless Workflow catalog.
    """
    raise NotImplementedError("Catalog custom function loading not implemented yet.")


def resolve_task_model(model: dict) -> Task:
    """
    Try to determine the task model from the provided dictionary.
    """
    for task in AllTasks:
        try:
            return task.model_validate(model)
        except ValidationError:
            continue
    raise DSLConfigurationError("Failed to resolve task model.")


async def load_custom_function(task: CallFunction) -> Task:
    """
    Loads a custom function, trying local, remote, and catalog sources in order.
    """
    loader_functions = (
        load_local_custom_function,
        load_remote_custom_function,
        load_catalog_custom_function,
    )
    for loader_function in loader_functions:
        try:
            model_json = await loader_function(task)
            return resolve_task_model(model_json)
        except (DSLConfigurationError, NotImplementedError):
            continue

    raise DSLConfigurationError(
        f"Failed to load the definition for custom function {task.call}"
    )


__all__ = [
    "load_custom_function",
]
