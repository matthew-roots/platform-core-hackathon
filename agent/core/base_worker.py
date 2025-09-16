"""Base worker class with persistence integration for Temporal workers."""

import logging
import os
from typing import List, Optional, Sequence, Any, Dict
from concurrent.futures import ThreadPoolExecutor

from temporalio.client import Client
from temporalio.worker import Worker, Interceptor

from .interceptors.persistence import (
    PersistenceInterceptor,
    PersistenceConfig,
    create_persistence_interceptor,
    create_persistence_interceptor_from_env,
)
from .interceptors.persistence_interceptor import _set_worker_client, _signal_persistence_workflow


logger = logging.getLogger(__name__)


class PersistenceEnabledWorker:
    """Enhanced Temporal worker with built-in persistence support."""
    
    def __init__(
        self,
        client: Client,
        task_queue: str,
        workflows: Optional[Sequence] = None,
        activities: Optional[Sequence] = None,
        service_domain: str = "default",
        max_concurrent_activities: int = 100,
        max_concurrent_workflow_tasks: int = 100,
        persistence_config: Optional[PersistenceConfig] = None,
        persistence_workflow_id: str = "persistence-workflow",
        persistence_workflow_class: str = "PersistenceCollectorWorkflow",
        persistence_workflow_task_queue: str = "persistence-queue",
        enable_entity_detection: bool = True,
        enable_lifecycle_tracking: bool = True,
        additional_interceptors: Optional[List[Interceptor]] = None,
        activity_executor: Optional[ThreadPoolExecutor] = None,
        **kwargs
    ):
        """
        Initialize persistence-enabled worker.
        
        Args:
            client: Temporal client instance
            task_queue: Task queue name for this worker
            workflows: List of workflow classes to register
            activities: List of activity functions to register
            service_domain: Service domain for persistence grouping
            max_concurrent_activities: Max concurrent activity executions
            max_concurrent_workflow_tasks: Max concurrent workflow task executions
            persistence_config: Custom persistence configuration
            persistence_workflow_id: ID of the persistence workflow to signal
            persistence_workflow_class: Name of the collector workflow class
            persistence_workflow_task_queue: Task queue for the collector workflow
            enable_entity_detection: Whether to detect entities in outputs
            enable_lifecycle_tracking: Whether to track lifecycle events
            additional_interceptors: Additional interceptors to add
            activity_executor: Custom thread pool executor for activities
            **kwargs: Additional arguments passed to the Temporal Worker
        """
        self.client = client
        self.task_queue = task_queue
        self.workflows = list(workflows or [])
        self.activities = list(activities or [])
        
        # Auto-register the signaling activity for time-skipping test environments
        if _signal_persistence_workflow not in self.activities:
            self.activities.append(_signal_persistence_workflow)
        self.service_domain = service_domain
        self.max_concurrent_activities = max_concurrent_activities
        self.max_concurrent_workflow_tasks = max_concurrent_workflow_tasks
        self.additional_interceptors = additional_interceptors or []
        self.activity_executor = activity_executor
        self.worker_kwargs = kwargs
        
        # Initialize persistence configuration
        self._init_persistence(
            persistence_config,
            persistence_workflow_id,
            persistence_workflow_class,
            persistence_workflow_task_queue,
            enable_entity_detection,
            enable_lifecycle_tracking
        )
        
        # Create the actual worker
        self.worker: Optional[Worker] = None
    
    def _init_persistence(
        self,
        config: Optional[PersistenceConfig],
        workflow_id: str,
        workflow_class: str,
        workflow_task_queue: str,
        entity_detection: bool,
        lifecycle_tracking: bool
    ) -> None:
        """Initialize persistence configuration."""
        if config is None:
            # Create config from environment or defaults
            config = PersistenceConfig.from_env()
            
            # Override with explicit parameters
            config.persistence_workflow_id = workflow_id
            config.persistence_workflow_class = workflow_class
            config.persistence_workflow_task_queue = workflow_task_queue
            config.entity_detection_enabled = entity_detection
            config.lifecycle_tracking_enabled = lifecycle_tracking
        
        self.persistence_config = config
        
        # Create persistence interceptor
        self.persistence_interceptor = PersistenceInterceptor(config)
        
        # Note: No longer auto-registering signal activity since we use direct workflow signaling
        
        logger.info(
            f"Persistence initialized for worker domain '{self.service_domain}' "
            f"on task queue '{self.task_queue}' with workflow ID '{workflow_id}'"
        )
    
    def create_worker(self) -> Worker:
        """Create the Temporal worker with persistence interceptors."""
        if self.worker is not None:
            return self.worker
        
        # Create interceptors list with persistence first
        interceptors = [self.persistence_interceptor]
        
        # Add any additional interceptors
        interceptors.extend(self.additional_interceptors)
        
        # Create worker with persistence
        self.worker = Worker(
            self.client,
            task_queue=self.task_queue,
            workflows=self.workflows,
            activities=self.activities,
            interceptors=interceptors,
            max_concurrent_activities=self.max_concurrent_activities,
            max_concurrent_workflow_tasks=self.max_concurrent_workflow_tasks,
            activity_executor=self.activity_executor,
            **self.worker_kwargs
        )
        
        logger.info(
            f"Created persistence-enabled worker for domain '{self.service_domain}' "
            f"with {len(self.workflows)} workflows and {len(self.activities)} activities"
        )
        
        return self.worker
    
    async def __aenter__(self):
        """Async context manager entry."""
        # Set the worker client for persistence activities to use
        _set_worker_client(self.client)
        
        worker = self.create_worker()
        await worker.__aenter__()
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        """Async context manager exit."""
        if self.worker:
            result = await self.worker.__aexit__(exc_type, exc_val, exc_tb)
            return result
    
    async def run(self) -> None:
        """Run the worker (alternative to context manager)."""
        # Set the worker client for persistence activities to use
        _set_worker_client(self.client)
        
        worker = self.create_worker()
        await worker.run()
    
    def get_persistence_config(self) -> PersistenceConfig:
        """Get the current persistence configuration."""
        return self.persistence_config
    
    def get_persistence_stats(self) -> Dict[str, Any]:
        """Get persistence statistics."""
        return {
            "enabled": self.persistence_config.enabled,
            "entity_detection_enabled": self.persistence_config.entity_detection_enabled,
            "lifecycle_tracking_enabled": self.persistence_config.lifecycle_tracking_enabled,
            "persistence_workflow_id": self.persistence_config.persistence_workflow_id,
            "batch_size": self.persistence_config.batch_size,
            "max_entity_size_bytes": self.persistence_config.max_entity_size_bytes,
        }


def create_persistence_enabled_worker(
    client: Client,
    task_queue: str,
    workflows: Optional[Sequence] = None,
    activities: Optional[Sequence] = None,
    service_domain: str = "default",
    max_concurrent_activities: int = 100,
    max_concurrent_workflow_tasks: int = 100,
    persistence_workflow_id: str = "persistence-workflow",
    persistence_workflow_class: str = "PersistenceCollectorWorkflow",
    persistence_workflow_task_queue: str = "persistence-queue",
    enable_entity_detection: bool = True,
    enable_lifecycle_tracking: bool = True,
    persistence_config: Optional[PersistenceConfig] = None,
    **kwargs
) -> PersistenceEnabledWorker:
    """
    Factory function to create a persistence-enabled worker.
    
    This is the recommended way to create workers with persistence support.
    Just like the telemetry version, this automatically handles all the boilerplate.
    
    Args:
        client: Temporal client instance
        task_queue: Task queue name for this worker
        workflows: List of workflow classes to register
        activities: List of activity functions to register
        service_domain: Service domain for persistence grouping (e.g., 'dsl', 'document-processing')
        max_concurrent_activities: Max concurrent activity executions
        max_concurrent_workflow_tasks: Max concurrent workflow task executions
        persistence_workflow_id: ID of the persistence workflow to signal
        persistence_workflow_class: Name of the collector workflow class
        persistence_workflow_task_queue: Task queue for the collector workflow
        enable_entity_detection: Whether to detect entities in outputs
        enable_lifecycle_tracking: Whether to track lifecycle events
        persistence_config: Custom persistence configuration (overrides other persistence params)
        **kwargs: Additional arguments passed to the Temporal Worker
    
    Returns:
        PersistenceEnabledWorker instance ready to use
        
    Example:
        ```python
        from temporalio.client import Client
        from core.base_worker import create_persistence_enabled_worker
        
        client = await Client.connect("localhost:7233")
        
        # That's it! Persistence is automatic - no manual interceptor setup needed
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="my-queue",
            workflows=[MyWorkflow],
            activities=[my_activity],
            service_domain="my-service"
        )
        
        await worker.run()
        ```
    """
    return PersistenceEnabledWorker(
        client=client,
        task_queue=task_queue,
        workflows=workflows,
        activities=activities,
        service_domain=service_domain,
        max_concurrent_activities=max_concurrent_activities,
        max_concurrent_workflow_tasks=max_concurrent_workflow_tasks,
        persistence_config=persistence_config,
        persistence_workflow_id=persistence_workflow_id,
        persistence_workflow_class=persistence_workflow_class,
        persistence_workflow_task_queue=persistence_workflow_task_queue,
        enable_entity_detection=enable_entity_detection,
        enable_lifecycle_tracking=enable_lifecycle_tracking,
        **kwargs
    )


def create_minimal_persistence_worker(
    client: Client,
    task_queue: str,
    workflows: Optional[Sequence] = None,
    activities: Optional[Sequence] = None,
    **kwargs
) -> PersistenceEnabledWorker:
    """
    Create a worker with minimal persistence (lifecycle tracking only).
    
    This is useful when you only want lifecycle tracking without entity detection.
    
    Args:
        client: Temporal client instance
        task_queue: Task queue name for this worker
        workflows: List of workflow classes to register
        activities: List of activity functions to register
        **kwargs: Additional arguments passed to the worker
    
    Returns:
        PersistenceEnabledWorker with minimal persistence configuration
    """
    return create_persistence_enabled_worker(
        client=client,
        task_queue=task_queue,
        workflows=workflows,
        activities=activities,
        enable_entity_detection=False,
        enable_lifecycle_tracking=True,
        **kwargs
    )


def create_entity_only_persistence_worker(
    client: Client,
    task_queue: str,
    workflows: Optional[Sequence] = None,
    activities: Optional[Sequence] = None,
    **kwargs
) -> PersistenceEnabledWorker:
    """
    Create a worker with entity detection only (no lifecycle tracking).
    
    This is useful when you only want entity detection without lifecycle events.
    
    Args:
        client: Temporal client instance
        task_queue: Task queue name for this worker
        workflows: List of workflow classes to register
        activities: List of activity functions to register
        **kwargs: Additional arguments passed to the worker
    
    Returns:
        PersistenceEnabledWorker with entity-only persistence configuration
    """
    return create_persistence_enabled_worker(
        client=client,
        task_queue=task_queue,
        workflows=workflows,
        activities=activities,
        enable_entity_detection=True,
        enable_lifecycle_tracking=False,
        **kwargs
    )


def setup_logging_for_persistence(service_domain: str = "default", log_level: str = "INFO") -> None:
    """Setup logging configuration optimized for persistence integration."""
    logging.basicConfig(
        level=getattr(logging, log_level.upper()),
        format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
        handlers=[
            logging.StreamHandler(),
        ]
    )
    
    # Set specific logger levels
    logging.getLogger("temporalio").setLevel(logging.INFO)
    logging.getLogger("core.interceptors.persistence").setLevel(logging.INFO)
    
    logger.info(f"Logging configured for persistence domain: {service_domain}")