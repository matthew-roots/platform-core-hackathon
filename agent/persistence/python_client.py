"""
Python client utilities for persistence activities.

This module provides convenience functions for Python workflows to interact
with the TypeScript persistence activities.
"""

from datetime import timedelta
from typing import Any, Dict, List, Optional

from temporalio import workflow
from temporalio.common import RetryPolicy


# Default task queue for persistence activities
PERSISTENCE_TASK_QUEUE = "persistence-activities"

# Default retry policy for persistence activities
DEFAULT_RETRY_POLICY = RetryPolicy(
    maximum_attempts=3,
    initial_interval=timedelta(seconds=1),
    maximum_interval=timedelta(seconds=30),
    backoff_coefficient=2.0,
    non_retryable_error_types=["SyntaxError", "TypeError", "ValidationError"],
)

# Default timeout for persistence activities
DEFAULT_TIMEOUT = timedelta(minutes=5)


class PersistenceClient:
    """
    Client for calling persistence activities from Python workflows.
    """
    
    def __init__(
        self,
        task_queue: str = PERSISTENCE_TASK_QUEUE,
        retry_policy: Optional[RetryPolicy] = None,
        timeout: timedelta = DEFAULT_TIMEOUT,
    ):
        self.task_queue = task_queue
        self.retry_policy = retry_policy or DEFAULT_RETRY_POLICY
        self.timeout = timeout

    async def record_flow_execution_start(self, data: Dict[str, Any]) -> None:
        """Record the start of a flow execution."""
        await workflow.execute_activity(
            "recordFlowExecutionStart",
            data,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def record_flow_execution_complete(
        self, 
        flow_execution_id: str, 
        output: Optional[Any] = None
    ) -> None:
        """Record the completion of a flow execution."""
        await workflow.execute_activity(
            "recordFlowExecutionComplete",
            [flow_execution_id, output],
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def record_flow_execution_error(
        self, 
        flow_execution_id: str, 
        error: Any
    ) -> None:
        """Record an error in a flow execution."""
        await workflow.execute_activity(
            "recordFlowExecutionError",
            [flow_execution_id, error],
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def record_step_execution(self, data: Dict[str, Any]) -> None:
        """Record a step execution."""
        await workflow.execute_activity(
            "recordStepExecution",
            data,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def persist_items(self, items: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Persist a list of items."""
        return await workflow.execute_activity(
            "persistItems",
            items,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def persist_documents(self, documents: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Persist a list of documents."""
        return await workflow.execute_activity(
            "persistDocuments",
            documents,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def persist_fields(self, fields: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Persist a list of fields."""
        return await workflow.execute_activity(
            "persistFields",
            fields,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def persist_nested_entities(self, data: Dict[str, List[Dict[str, Any]]]) -> Dict[str, Any]:
        """Persist nested entities (items, documents, fields) in a transaction."""
        return await workflow.execute_activity(
            "persistNestedEntities",
            data,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def create_artifact(self, data: Dict[str, Any]) -> str:
        """Create an artifact and return its ID."""
        return await workflow.execute_activity(
            "createArtifact",
            data,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def get_artifact(self, artifact_id: str) -> Optional[Dict[str, Any]]:
        """Get an artifact by ID."""
        return await workflow.execute_activity(
            "getArtifact",
            artifact_id,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def create_checkpoint(self, data: Dict[str, Any]) -> str:
        """Create a checkpoint and return its ID."""
        return await workflow.execute_activity(
            "createCheckpoint",
            data,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def get_latest_checkpoint(self, flow_execution_id: str) -> Optional[Dict[str, Any]]:
        """Get the latest checkpoint for a flow execution."""
        return await workflow.execute_activity(
            "getLatestCheckpoint",
            flow_execution_id,
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def process_batch(
        self, 
        items: List[Any], 
        processor_name: str, 
        batch_size: Optional[int] = None
    ) -> List[Any]:
        """Process items in batches using the specified processor."""
        return await workflow.execute_activity(
            "processBatch",
            [items, processor_name, batch_size],
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )

    async def health_check(self) -> Dict[str, str]:
        """Check the health of the persistence service."""
        return await workflow.execute_activity(
            "healthCheck",
            task_queue=self.task_queue,
            retry_policy=self.retry_policy,
            start_to_close_timeout=self.timeout,
        )


# Default client instance
persistence_client = PersistenceClient()