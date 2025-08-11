from temporalio.client import Client
from temporalio.contrib.pydantic import pydantic_data_converter

from agent.config import (
    TEMPORAL_CLUSTER_URL,
    TEMPORAL_CLUSTER_NAMESPACE,
    TEMPORAL_CLUSTER_API_KEY,
)

client: Client = None


async def get_temporal_client() -> Client:
    global client

    client = client or await Client.connect(
        target_host=TEMPORAL_CLUSTER_URL,
        namespace=TEMPORAL_CLUSTER_NAMESPACE,
        api_key=TEMPORAL_CLUSTER_API_KEY,
        data_converter=pydantic_data_converter,
    )

    return client
