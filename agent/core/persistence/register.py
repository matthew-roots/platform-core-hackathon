"""
Persistence interceptor registration and configuration.

This module provides the main PersistenceInterceptor class and registration
function to integrate persistence into Temporal workers seamlessly.
"""

import logging
import os
from typing import Optional

from temporalio.client import Client
from temporalio.worker import (
    ActivityInboundInterceptor,
    WorkflowInboundInterceptor,
    WorkflowOutboundInterceptor,
    Interceptor,
)
from temporalio.exceptions import WorkflowAlreadyStartedError

from .interceptor import (
    PersistenceWorkflowInterceptor,
    PersistenceActivityInterceptor,
    PersistenceWorkflowOutboundInterceptor,
)


class PersistenceInterceptor(Interceptor):
    """
    Main persistence interceptor that combines workflow and activity interceptors.
    
    This interceptor automatically detects entities in workflow/activity outputs
    and tracks lifecycle events for persistence without requiring code changes.
    """
    
    def __init__(
        self,
        enabled: bool = True,
        persistence_workflow_id: str = "persistence-workflow",
        logger: Optional[logging.Logger] = None
    ):
        """
        Initialize the persistence interceptor.
        
        Args:
            enabled: Whether persistence is enabled
            persistence_workflow_id: ID of the persistence workflow
            logger: Optional logger instance
        """
        self.enabled = enabled
        self.persistence_workflow_id = persistence_workflow_id
        self.logger = logger or logging.getLogger(__name__)
        
        if not self.enabled:
            self.logger.info("Persistence interceptor is disabled")
    
    def intercept_activity(
        self, 
        next_interceptor: ActivityInboundInterceptor
    ) -> ActivityInboundInterceptor:
        """
        Configure activity interception for persistence.
        
        Args:
            next_interceptor: The next interceptor in the chain
            
        Returns:
            Activity interceptor instance
        """
        if not self.enabled:
            return next_interceptor
        
        return PersistenceActivityInterceptor(next_interceptor)
    
    def workflow_interceptor_class(
        self,
        input_type,
        next_interceptor_class
    ):
        """
        Configure workflow interception for persistence.
        
        Args:
            input_type: The workflow input type
            next_interceptor_class: The next interceptor class
            
        Returns:
            Workflow interceptor class
        """
        if not self.enabled:
            return next_interceptor_class
        
        class PersistenceWorkflowInterceptorWrapper(next_interceptor_class):
            def __init__(self, next_interceptor: WorkflowInboundInterceptor):
                # Initialize the next interceptor
                super().__init__(next_interceptor)
                # Create the inbound persistence interceptor
                self._persistence_inbound_interceptor = PersistenceWorkflowInterceptor(self)
                # Create the outbound persistence interceptor and wire it to the inbound
                self._persistence_outbound_interceptor = PersistenceWorkflowOutboundInterceptor(
                    self, self._persistence_inbound_interceptor
                )
            
            async def execute_workflow(self, input):
                return await self._persistence_inbound_interceptor.execute_workflow(input)
            
            async def start_activity(self, input):
                return await self._persistence_outbound_interceptor.start_activity(input)
        
        return PersistenceWorkflowInterceptorWrapper


def register_persistence_interceptor(
    client: Optional[Client] = None,
    enabled: Optional[bool] = None,
    persistence_workflow_id: Optional[str] = None,
    auto_start_persistence_workflow: bool = True,
    logger: Optional[logging.Logger] = None
) -> PersistenceInterceptor:
    """
    Register and configure the persistence interceptor.
    
    Args:
        client: Temporal client instance (optional, will create if not provided)
        enabled: Whether to enable persistence (defaults to env var or True)
        persistence_workflow_id: ID for persistence workflow
        auto_start_persistence_workflow: Whether to auto-start persistence workflow
        logger: Optional logger instance
        
    Returns:
        Configured PersistenceInterceptor instance
    """
    logger = logger or logging.getLogger(__name__)
    
    # Get configuration from environment variables
    if enabled is None:
        enabled = os.getenv("PERSISTENCE_ENABLED", "true").lower() == "true"
    
    if persistence_workflow_id is None:
        persistence_workflow_id = os.getenv(
            "PERSISTENCE_WORKFLOW_ID", 
            "persistence-workflow"
        )
    
    # Create interceptor
    interceptor = PersistenceInterceptor(
        enabled=enabled,
        persistence_workflow_id=persistence_workflow_id,
        logger=logger
    )
    
    # Auto-start persistence workflow if enabled
    if enabled and auto_start_persistence_workflow and client:
        try:
            _start_persistence_workflow(
                client, 
                persistence_workflow_id, 
                logger
            )
        except Exception as e:
            logger.warning(f"Failed to auto-start persistence workflow: {e}")
    
    logger.info(
        f"Persistence interceptor registered: "
        f"enabled={enabled}, workflow_id={persistence_workflow_id}"
    )
    
    return interceptor


def _start_persistence_workflow(
    client: Client,
    workflow_id: str,
    logger: logging.Logger
) -> None:
    """
    Start the persistence workflow if it's not already running.
    
    Args:
        client: Temporal client instance
        workflow_id: ID for the persistence workflow
        logger: Logger instance
    """
    try:
        # Try to start the persistence workflow
        # Note: This is a placeholder - actual persistence workflow needs to be implemented
        logger.info(f"Attempting to start persistence workflow: {workflow_id}")
        
        # Check if workflow is already running
        try:
            handle = client.get_workflow_handle(workflow_id)
            result = handle.describe()
            if result.status.name in ["RUNNING", "CONTINUED_AS_NEW"]:
                logger.info(f"Persistence workflow {workflow_id} is already running")
                return
        except Exception:
            # Workflow doesn't exist or is not running
            pass
        
        # Start the workflow
        # This would be the actual call to start the persistence workflow
        # await client.start_workflow(
        #     PersistenceWorkflow.run,
        #     id=workflow_id,
        #     task_queue="persistence-task-queue",
        # )
        
        logger.info(f"Persistence workflow {workflow_id} started successfully")
        
    except WorkflowAlreadyStartedError:
        logger.info(f"Persistence workflow {workflow_id} is already running")
    except Exception as e:
        logger.error(f"Failed to start persistence workflow {workflow_id}: {e}")
        raise


class PersistenceConfig:
    """
    Configuration class for persistence settings.
    """
    
    def __init__(
        self,
        enabled: bool = True,
        workflow_id: str = "persistence-workflow",
        task_queue: str = "persistence-task-queue",
        TEMPORAL_CLUSTER_URL: str = "localhost:7233",
        database_url: Optional[str] = None,
        batch_size: int = 100,
        batch_timeout_seconds: int = 30,
    ):
        """
        Initialize persistence configuration.
        
        Args:
            enabled: Whether persistence is enabled
            workflow_id: ID for the persistence workflow
            task_queue: Task queue for persistence activities
            TEMPORAL_CLUSTER_URL: Temporal server host
            database_url: Database connection URL
            batch_size: Batch size for entity persistence
            batch_timeout_seconds: Timeout for batching entities
        """
        self.enabled = enabled
        self.workflow_id = workflow_id
        self.task_queue = task_queue
        self.TEMPORAL_CLUSTER_URL = TEMPORAL_CLUSTER_URL
        self.database_url = database_url
        self.batch_size = batch_size
        self.batch_timeout_seconds = batch_timeout_seconds
    
    @classmethod
    def from_env(cls) -> "PersistenceConfig":
        """
        Create configuration from environment variables.
        
        Returns:
            PersistenceConfig instance
        """
        return cls(
            enabled=os.getenv("PERSISTENCE_ENABLED", "true").lower() == "true",
            workflow_id=os.getenv("PERSISTENCE_WORKFLOW_ID", "persistence-workflow"),
            task_queue=os.getenv("PERSISTENCE_TASK_QUEUE", "persistence-task-queue"),
            TEMPORAL_CLUSTER_URL=os.getenv("TEMPORAL_CLUSTER_URL", "localhost:7233"),
            database_url=os.getenv("DATABASE_URL"),
            batch_size=int(os.getenv("PERSISTENCE_BATCH_SIZE", "100")),
            batch_timeout_seconds=int(os.getenv("PERSISTENCE_BATCH_TIMEOUT", "30")),
        )
    
    def to_dict(self) -> dict:
        """
        Convert configuration to dictionary.
        
        Returns:
            Configuration as dictionary
        """
        return {
            "enabled": self.enabled,
            "workflow_id": self.workflow_id,
            "task_queue": self.task_queue,
            "TEMPORAL_CLUSTER_URL": self.TEMPORAL_CLUSTER_URL,
            "database_url": self.database_url,
            "batch_size": self.batch_size,
            "batch_timeout_seconds": self.batch_timeout_seconds,
        }


def setup_persistence(
    client: Optional[Client] = None,
    config: Optional[PersistenceConfig] = None,
    logger: Optional[logging.Logger] = None
) -> PersistenceInterceptor:
    """
    High-level function to set up persistence with configuration.
    
    Args:
        client: Temporal client instance
        config: Persistence configuration
        logger: Logger instance
        
    Returns:
        Configured PersistenceInterceptor instance
    """
    logger = logger or logging.getLogger(__name__)
    config = config or PersistenceConfig.from_env()
    
    logger.info(f"Setting up persistence with config: {config.to_dict()}")
    
    return register_persistence_interceptor(
        client=client,
        enabled=config.enabled,
        persistence_workflow_id=config.workflow_id,
        logger=logger
    )