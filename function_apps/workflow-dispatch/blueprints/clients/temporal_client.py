import os

from temporalio.client import Client
from temporalio.contrib.pydantic import pydantic_data_converter

TEMPORAL_CLUSTER_URL = os.environ.get("TEMPORAL_CLUSTER_URL")
TEMPORAL_CLUSTER_NAMESPACE = os.environ.get("TEMPORAL_CLUSTER_NAMESPACE")
TEMPORAL_CLUSTER_API_KEY = os.environ.get("TEMPORAL_CLUSTER_API_KEY")
TEMPORAL_CLUSTER_TASK_QUEUE = os.environ.get("TEMPORAL_CLUSTER_TASK_QUEUE")

_client: Client = None


async def get_temporal_client() -> Client:
    global _client

    _client = _client or await Client.connect(
        target_host=TEMPORAL_CLUSTER_URL,
        namespace=TEMPORAL_CLUSTER_NAMESPACE,
        api_key=TEMPORAL_CLUSTER_API_KEY,
        data_converter=pydantic_data_converter,
    )

    return _client
