"""
Temporal persistence workflow for managing entity persistence and lifecycle tracking.

This workflow receives signals for entity persistence operations and coordinates
database operations through TypeScript activities. It implements batching,
continue-as-new patterns, and lifecycle tracking.
"""

import asyncio
from datetime import timedelta
from typing import Dict, List, Any, Optional

from temporalio import workflow
from temporalio.common import RetryPolicy

# Import persistence state models
from ..models.persistence_state import (
    PersistenceState,
    PersistenceOperation,
    LifecycleEvent,
)


@workflow.defn
class PersistenceWorkflow:
    """
    Long-running Temporal workflow for entity persistence and lifecycle tracking.

    Features:
    - Automatic batching of entities for efficiency
    - Continue-as-new pattern for long-running workflows
    - Lifecycle event tracking
    - Performance metrics
    - Graceful shutdown support
    """

    # Workflow configuration constants
    MAX_OPERATIONS_PER_RUN = 10000
    BATCH_SIZE = 100
    FLUSH_INTERVAL_SECONDS = 5

    def __init__(self) -> None:
        """Initialize the persistence workflow."""
        self.state = PersistenceState(
            max_operations_per_run=self.MAX_OPERATIONS_PER_RUN,
            batch_size=self.BATCH_SIZE,
        )
        # Set timestamps using workflow.now() after state creation
        self.state.workflow_start_time = workflow.now()
        self.state.metrics.workflow_start_time = workflow.now()
        self.logger = workflow.logger
        self.last_flush_time = workflow.now()

    @workflow.run
    async def run(self, initial_state: Optional[Dict[str, Any]] = None) -> None:
        """
        Main workflow execution method.

        Args:
            initial_state: Optional state to restore from continue-as-new
        """
        # Restore state if provided (for continue-as-new)
        if initial_state:
            self._restore_state(initial_state)

        self.logger.info(
            f"Starting persistence workflow with state: "
            f"operations={self.state.operation_count}, "
            f"pending_entities={self.state.get_pending_entity_count()}"
        )

        # Start periodic flush timer
        asyncio.create_task(self._periodic_flush())

        # Main workflow loop
        while not self.state.is_shutting_down:
            try:
                # Check if we need to continue as new
                if self.state.should_continue_as_new():
                    await self._continue_as_new()
                    return

                # Wait for signals or timeout for periodic operations
                await workflow.wait_condition(
                    lambda: False,  # Never complete, just wait for signals
                    timeout=timedelta(seconds=self.FLUSH_INTERVAL_SECONDS),
                )

            except asyncio.TimeoutError:
                # Periodic operations (flush if needed)
                await self._handle_periodic_flush()
            except Exception as e:
                self.logger.error(f"Error in persistence workflow main loop: {e}")
                await asyncio.sleep(1)

        # Final cleanup before shutdown
        await self._final_flush()
        self.logger.info("Persistence workflow shutting down gracefully")

    @workflow.signal
    async def persist_entities(
        self,
        operation: str,
        entities: List[Dict[str, Any]],
        metadata: Optional[Dict[str, Any]] = None,
    ) -> None:
        """
        Signal handler for persisting entities (items, documents, fields, relationships).

        Args:
            operation: The persistence operation type
            entities: List of entities to persist
            metadata: Optional metadata for the operation
        """
        try:
            op_enum = PersistenceOperation(operation)
            self.logger.info(
                f"Received persist_entities signal: {operation} with {len(entities)} entities"
            )

            # Add entities to batch
            for entity in entities:
                batch_full = self.state.add_entity_to_batch(op_enum, entity)

                # Process batch if full
                if batch_full:
                    await self._process_batch(op_enum)

            self.state.increment_operation()
            self.state.metrics.increment_operation(op_enum, len(entities))

        except ValueError as e:
            self.logger.error(f"Invalid operation type: {operation}, error: {e}")
        except Exception as e:
            self.logger.error(f"Error in persist_entities signal: {e}")

    @workflow.signal
    async def track_lifecycle(
        self,
        event_type: str,
        workflow_id: str,
        step_id: Optional[str] = None,
        status: str = "active",
        metadata: Optional[Dict[str, Any]] = None,
    ) -> None:
        """
        Signal handler for tracking workflow/step lifecycle events.

        Args:
            event_type: Type of lifecycle event (e.g., "workflow_started", "step_completed")
            workflow_id: ID of the workflow
            step_id: Optional ID of the step
            status: Status of the event
            metadata: Optional metadata for the event
        """
        try:
            self.logger.info(
                f"Received track_lifecycle signal: {event_type} for workflow {workflow_id}"
            )

            event = LifecycleEvent(
                event_type=event_type,
                workflow_id=workflow_id,
                step_id=step_id,
                status=status,
                metadata=metadata or {},
                timestamp=workflow.now(),
            )

            self.state.add_lifecycle_event(event)

            # Process lifecycle events if we have enough
            if len(self.state.lifecycle_events) >= self.BATCH_SIZE:
                await self._process_lifecycle_events()

            self.state.increment_operation()

        except Exception as e:
            self.logger.error(f"Error in track_lifecycle signal: {e}")

    @workflow.signal
    async def create_artifact(
        self, artifact_data: Dict[str, Any], metadata: Optional[Dict[str, Any]] = None
    ) -> None:
        """
        Signal handler for creating artifact records.

        Args:
            artifact_data: Data for the artifact to create
            metadata: Optional metadata for the operation
        """
        try:
            self.logger.info(f"Received create_artifact signal")

            # Add to artifacts batch
            batch_full = self.state.add_entity_to_batch(
                PersistenceOperation.CREATE_ARTIFACT, artifact_data
            )

            if batch_full:
                await self._process_batch(PersistenceOperation.CREATE_ARTIFACT)

            self.state.increment_operation()
            self.state.metrics.increment_operation(PersistenceOperation.CREATE_ARTIFACT)

        except Exception as e:
            self.logger.error(f"Error in create_artifact signal: {e}")

    @workflow.signal
    async def create_checkpoint(
        self, checkpoint_data: Dict[str, Any], metadata: Optional[Dict[str, Any]] = None
    ) -> None:
        """
        Signal handler for creating checkpoint records.

        Args:
            checkpoint_data: Data for the checkpoint to create
            metadata: Optional metadata for the operation
        """
        try:
            self.logger.info(f"Received create_checkpoint signal")

            # Add to checkpoints batch
            batch_full = self.state.add_entity_to_batch(
                PersistenceOperation.CREATE_CHECKPOINT, checkpoint_data
            )

            if batch_full:
                await self._process_batch(PersistenceOperation.CREATE_CHECKPOINT)

            self.state.increment_operation()
            self.state.metrics.increment_operation(
                PersistenceOperation.CREATE_CHECKPOINT
            )

        except Exception as e:
            self.logger.error(f"Error in create_checkpoint signal: {e}")

    @workflow.signal
    async def shutdown(self) -> None:
        """Signal handler for graceful shutdown."""
        self.logger.info("Received shutdown signal")
        self.state.is_shutting_down = True

    @workflow.query
    def get_status(self) -> Dict[str, Any]:
        """
        Query handler for current workflow status.

        Returns:
            Dictionary containing workflow status information
        """
        return self.state.get_status_summary()

    @workflow.query
    def get_metrics(self) -> Dict[str, Any]:
        """
        Query handler for performance metrics.

        Returns:
            Dictionary containing performance metrics
        """
        runtime = workflow.now() - self.state.workflow_start_time

        return {
            "total_operations": self.state.metrics.total_operations,
            "total_entities_processed": self.state.metrics.total_entities_processed,
            "total_batches_processed": self.state.metrics.total_batches_processed,
            "operations_by_type": {
                op.value: count
                for op, count in self.state.metrics.operations_by_type.items()
            },
            "workflow_runtime_seconds": runtime.total_seconds(),
            "last_flush_time": self.state.metrics.last_flush_time,
            "pending_entity_count": self.state.get_pending_entity_count(),
        }

    async def _process_batch(self, operation: PersistenceOperation) -> None:
        """
        Process a batch of entities for the specified operation.

        Args:
            operation: The persistence operation to process
        """
        batch = self.state.get_and_clear_batch(operation)

        if not batch.entities:
            return

        self.logger.info(
            f"Processing batch for {operation.value} with {len(batch.entities)} entities"
        )

        try:
            # Call appropriate TypeScript activity based on operation type
            if operation == PersistenceOperation.PERSIST_ITEMS:
                await self._call_persist_items_activity(batch.entities)
            elif operation == PersistenceOperation.PERSIST_DOCUMENTS:
                await self._call_persist_documents_activity(batch.entities)
            elif operation == PersistenceOperation.PERSIST_FIELDS:
                await self._call_persist_fields_activity(batch.entities)
            elif operation == PersistenceOperation.CREATE_RELATIONSHIPS:
                await self._call_create_relationships_activity(batch.entities)
            elif operation == PersistenceOperation.CREATE_ARTIFACT:
                await self._call_create_artifact_activity(batch.entities)
            elif operation == PersistenceOperation.CREATE_CHECKPOINT:
                await self._call_create_checkpoint_activity(batch.entities)

            self.state.metrics.increment_batch()
            self.logger.info(f"Successfully processed batch for {operation.value}")

        except Exception as e:
            self.logger.error(f"Error processing batch for {operation.value}: {e}")
            # Re-add entities to batch for retry (simple retry strategy)
            for entity in batch.entities:
                self.state.add_entity_to_batch(operation, entity)

    async def _process_lifecycle_events(self) -> None:
        """Process accumulated lifecycle events."""
        events = self.state.get_and_clear_lifecycle_events()

        if not events:
            return

        self.logger.info(f"Processing {len(events)} lifecycle events")

        try:
            # Separate workflow and step lifecycle events
            workflow_events = [e for e in events if e.step_id is None]
            step_events = [e for e in events if e.step_id is not None]

            self.logger.info(
                f"DEBUG: Separated events - workflow_events: {len(workflow_events)}, step_events: {len(step_events)}"
            )
            for e in events[:3]:  # Log first 3 events for debugging
                self.logger.info(
                    f"DEBUG: Event - type: {e.event_type}, workflow_id: {e.workflow_id}, step_id: {e.step_id}"
                )

            # Process workflow lifecycle events
            if workflow_events:
                await self._call_persist_workflow_lifecycle_activity(
                    [
                        {
                            "event_type": e.event_type,
                            "workflow_id": e.workflow_id,
                            "status": e.status,
                            "tenant_id": e.metadata.get("tenant_id")
                            if e.metadata
                            else None,
                            "flow_id": e.metadata.get("flow_id")
                            if e.metadata
                            else None,
                            "metadata": e.metadata,
                            "timestamp": e.timestamp.isoformat(),
                        }
                        for e in workflow_events
                    ]
                )

            # Process step lifecycle events
            if step_events:
                await self._call_persist_step_lifecycle_activity(
                    [
                        {
                            "event_type": e.event_type,
                            "workflow_id": e.workflow_id,
                            "step_id": e.step_id,
                            "status": e.status,
                            "flow_execution_id": e.metadata.get("flow_execution_id")
                            if e.metadata
                            else None,  # Extract to top-level
                            "step_execution_id": e.metadata.get("step_execution_id")
                            if e.metadata
                            else None,  # Extract to top-level
                            "tenant_id": e.metadata.get("tenant_id")
                            if e.metadata
                            else None,  # Extract to top-level
                            "activity_id": e.metadata.get("activity_id")
                            if e.metadata
                            else None,  # Extract to top-level
                            "activity_type": e.metadata.get("activity_type")
                            if e.metadata
                            else None,  # Extract to top-level
                            "metadata": e.metadata,
                            "timestamp": e.timestamp.isoformat(),
                        }
                        for e in step_events
                    ]
                )

            self.logger.info("Successfully processed lifecycle events")

        except Exception as e:
            self.logger.error(f"Error processing lifecycle events: {e}")
            # Re-add events for retry
            self.state.lifecycle_events.extend(events)

    async def _handle_periodic_flush(self) -> None:
        """Handle periodic flushing of pending entities."""
        current_time = workflow.now()
        time_since_last_flush = current_time - self.last_flush_time

        if time_since_last_flush.total_seconds() >= self.FLUSH_INTERVAL_SECONDS:
            await self._flush_all_pending()
            self.last_flush_time = current_time

    async def _periodic_flush(self) -> None:
        """Periodic flush task that runs in the background."""
        while not self.state.is_shutting_down:
            await asyncio.sleep(self.FLUSH_INTERVAL_SECONDS)
            await self._handle_periodic_flush()

    async def _flush_all_pending(self) -> None:
        """Flush all pending entities regardless of batch size."""
        self.logger.info(
            f"Flushing all pending entities - lifecycle_events: {len(self.state.lifecycle_events)}"
        )

        # Process all operations that have pending entities
        for operation in PersistenceOperation:
            if self.state.pending_batches.get(operation):
                self.logger.info(
                    f"Processing pending batch for operation {operation.value}"
                )
                await self._process_batch(operation)

        # Process any pending lifecycle events
        if self.state.lifecycle_events:
            self.logger.info(
                f"Processing {len(self.state.lifecycle_events)} pending lifecycle events"
            )
            await self._process_lifecycle_events()
        else:
            self.logger.info("No pending lifecycle events to process")

    async def _final_flush(self) -> None:
        """Final flush before workflow shutdown."""
        self.logger.info(
            f"Performing final flush before shutdown - lifecycle_events count: {len(self.state.lifecycle_events)}"
        )
        await self._flush_all_pending()
        self.logger.info("Final flush completed")

    async def _continue_as_new(self) -> None:
        """Continue the workflow as new with current state."""
        self.logger.info("Continuing workflow as new")

        # Flush all pending entities before continuing
        await self._flush_all_pending()

        # Prepare state for continuation
        state_for_continuation = {
            "operation_count": 0,  # Reset operation count
            "max_operations_per_run": self.state.max_operations_per_run,
            "batch_size": self.state.batch_size,
            "pending_batches": {
                op.value: [] for op in PersistenceOperation
            },  # Clear pending batches
            "is_shutting_down": self.state.is_shutting_down,
            "workflow_start_time": workflow.now().isoformat(),
            "metrics": {
                "total_operations": self.state.metrics.total_operations,
                "total_entities_processed": self.state.metrics.total_entities_processed,
                "total_batches_processed": self.state.metrics.total_batches_processed,
                "operations_by_type": {
                    op.value: count
                    for op, count in self.state.metrics.operations_by_type.items()
                },
                "last_flush_time": workflow.now().isoformat(),
            },
        }

        # Continue as new
        workflow.continue_as_new(args=[state_for_continuation])

    def _restore_state(self, state_data: Dict[str, Any]) -> None:
        """Restore workflow state from continue-as-new data."""
        self.logger.info("Restoring state from continue-as-new")

        self.state.operation_count = state_data.get("operation_count", 0)
        self.state.max_operations_per_run = state_data.get(
            "max_operations_per_run", self.MAX_OPERATIONS_PER_RUN
        )
        self.state.batch_size = state_data.get("batch_size", self.BATCH_SIZE)
        self.state.is_shutting_down = state_data.get("is_shutting_down", False)

        # Restore metrics
        metrics_data = state_data.get("metrics", {})
        self.state.metrics.total_operations = metrics_data.get("total_operations", 0)
        self.state.metrics.total_entities_processed = metrics_data.get(
            "total_entities_processed", 0
        )
        self.state.metrics.total_batches_processed = metrics_data.get(
            "total_batches_processed", 0
        )

        # Restore operations by type
        ops_by_type = metrics_data.get("operations_by_type", {})
        for op_str, count in ops_by_type.items():
            try:
                op = PersistenceOperation(op_str)
                self.state.metrics.operations_by_type[op] = count
            except ValueError:
                self.logger.warning(
                    f"Unknown operation type in restored state: {op_str}"
                )

    # TypeScript Activity Methods
    async def _call_persist_items_activity(self, items: List[Dict[str, Any]]) -> None:
        """Call TypeScript activity to persist items."""
        await workflow.execute_activity(
            "persistItems",
            items,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )

    async def _call_persist_documents_activity(
        self, documents: List[Dict[str, Any]]
    ) -> None:
        """Call TypeScript activity to persist documents."""
        await workflow.execute_activity(
            "persistDocuments",
            documents,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )

    async def _call_persist_fields_activity(self, fields: List[Dict[str, Any]]) -> None:
        """Call TypeScript activity to persist fields."""
        await workflow.execute_activity(
            "persistFields",
            fields,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )

    async def _call_create_relationships_activity(
        self, relationships: List[Dict[str, Any]]
    ) -> None:
        """Call TypeScript activity to create relationships."""
        await workflow.execute_activity(
            "createRelationships",
            relationships,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )

    async def _call_persist_workflow_lifecycle_activity(
        self, events: List[Dict[str, Any]]
    ) -> None:
        """Call TypeScript activity to persist workflow lifecycle events."""
        await workflow.execute_activity(
            "persistWorkflowLifecycle",
            events,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )

    async def _call_persist_step_lifecycle_activity(
        self, events: List[Dict[str, Any]]
    ) -> None:
        """Call TypeScript activity to persist step lifecycle events."""
        await workflow.execute_activity(
            "persistStepLifecycle",
            events,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )

    async def _call_create_artifact_activity(
        self, artifacts: List[Dict[str, Any]]
    ) -> None:
        """Call TypeScript activity to create artifacts."""
        await workflow.execute_activity(
            "createArtifact",
            artifacts,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )

    async def _call_create_checkpoint_activity(
        self, checkpoints: List[Dict[str, Any]]
    ) -> None:
        """Call TypeScript activity to create checkpoints."""
        await workflow.execute_activity(
            "createCheckpoint",
            checkpoints,
            task_queue="persistence-activities",
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(seconds=30),
                backoff_coefficient=2.0,
            ),
        )
