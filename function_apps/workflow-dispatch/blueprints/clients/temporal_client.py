import logging
import os
from threading import Lock

from temporalio.client import Client
from temporalio.contrib.pydantic import pydantic_data_converter

TEMPORAL_CLUSTER_URL = os.environ.get("TEMPORAL_CLUSTER_URL")
TEMPORAL_CLUSTER_NAMESPACE = os.environ.get("TEMPORAL_CLUSTER_NAMESPACE")
TEMPORAL_CLUSTER_API_KEY = os.environ.get("TEMPORAL_CLUSTER_API_KEY")
TEMPORAL_TASK_QUEUE = os.environ.get("temporal-task-queue")


class RootsTemporalClient:
    _connected_client = None
    _lock = Lock()

    @classmethod
    async def connect(cls) -> Client:
        if not cls._connected_client:
            with cls._lock:
                if not cls._connected_client:
                    logging.debug(f"Connecting to {TEMPORAL_CLUSTER_URL}...")
                    cls._connected_client = await Client.connect(
                        target_host=TEMPORAL_CLUSTER_URL,
                        namespace=TEMPORAL_CLUSTER_NAMESPACE,
                        api_key=TEMPORAL_CLUSTER_API_KEY,
                        data_converter=pydantic_data_converter,
                    )
                    logging.debug(f"Connected to {TEMPORAL_CLUSTER_URL}")
        return cls._connected_client

    def __init__(self):
        pass
