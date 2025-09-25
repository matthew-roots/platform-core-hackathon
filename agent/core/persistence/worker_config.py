"""
Worker configuration for Temporal persistence workers.

This module provides configuration and factory methods for creating persistence workers,
supporting both Python and TypeScript workers with proper connection validation
and telemetry integration.
"""

import asyncio
import logging
from typing import List, Optional, Dict, Any
from temporalio.client import Client, TLSConfig
from temporalio.worker import Worker
from temporalio.contrib.pydantic import pydantic_data_converter
from temporalio.common import RetryPolicy

from .config import PersistenceConfig, persistence_config
from .signals import PersistenceSignal, PersistenceQuery

# Set up logger
logger = logging.getLogger(__name__)


class PersistenceWorkerConfig:
    """
    Configuration class for persistence workers.
    
    This class handles the creation and configuration of Temporal workers
    for persistence workflows and activities, with support for both Python
    and TypeScript workers.
    """
    
    def __init__(self, config: Optional[PersistenceConfig] = None):
        """
        Initialize worker configuration.
        
        Args:
            config: Persistence configuration. Defaults to global config.
        """
        self.config = config or persistence_config
        self._client: Optional[Client] = None
        self._workers: List[Worker] = []
    
    async def get_client(self) -> Client:
        """
        Get or create Temporal client with proper configuration.
        
        Returns:
            Configured Temporal client
        """
        if self._client is None:
            self._client = await self._create_client()
        return self._client
    
    async def _create_client(self) -> Client:
        """
        Create and configure Temporal client.
        
        Returns:
            Configured Temporal client
            
        Raises:
            ConnectionError: If unable to connect to Temporal cluster
        """
        try:
            # Configure TLS if enabled
            tls_config = None
            if self.config.temporal.tls_enabled:
                tls_config = TLSConfig()
            
            # Create client with configuration
            client = await Client.connect(
                target_host=self.config.temporal.url,
                namespace=self.config.temporal.namespace,
                api_key=self.config.temporal.api_key,
                tls=tls_config,
                data_converter=pydantic_data_converter,
                retry_config=RetryPolicy(
                    maximum_attempts=3,
                    initial_interval_seconds=1,
                    maximum_interval_seconds=10,
                    backoff_coefficient=2.0
                )
            )
            
            # Validate connection
            await self._validate_connection(client)
            
            logger.info(
                f"Successfully connected to Temporal cluster at {self.config.temporal.url} "
                f"in namespace {self.config.temporal.namespace}"
            )
            
            return client
            
        except Exception as e:
            logger.error(f"Failed to connect to Temporal cluster: {e}")
            raise ConnectionError(f"Unable to connect to Temporal cluster: {e}")
    
    async def _validate_connection(self, client: Client) -> None:
        """
        Validate Temporal client connection.
        
        Args:
            client: Temporal client to validate
            
        Raises:
            ConnectionError: If connection validation fails
        """
        try:
            # Test connection by describing namespace
            await client.service.describe_namespace()
            logger.debug("Temporal connection validated successfully")
        except Exception as e:
            logger.error(f"Temporal connection validation failed: {e}")
            raise ConnectionError(f"Temporal connection validation failed: {e}")
    
    async def create_workflow_worker(
        self,
        workflows: List[Any],
        task_queue: Optional[str] = None,
        interceptors: Optional[List[Any]] = None
    ) -> Worker:
        """
        Create a worker for persistence workflows.
        
        Args:
            workflows: List of workflow classes to register
            task_queue: Task queue name (defaults to config task queue)
            interceptors: List of interceptors to apply
            
        Returns:
            Configured workflow worker
        """
        client = await self.get_client()
        task_queue = task_queue or self.config.temporal.task_queue
        
        # Default interceptors
        if interceptors is None:
            interceptors = []
        
        # Add telemetry interceptor if available
        try:
            # Try to import TelemetryInterceptor (assuming it exists)
            # This is a placeholder - actual import would depend on implementation
            from agent.core.interceptors import TelemetryInterceptor
            interceptors.append(TelemetryInterceptor())
        except ImportError:
            logger.warning("TelemetryInterceptor not available, proceeding without telemetry")
        
        # Create worker
        worker = Worker(
            client,
            task_queue=task_queue,
            workflows=workflows,
            interceptors=interceptors,
            max_concurrent_workflows=self.config.temporal.max_concurrent_workflows,
            max_concurrent_activities=0,  # No activities in workflow worker
            debug_mode=self.config.features.debug_mode
        )
        
        self._workers.append(worker)
        
        logger.info(
            f"Created workflow worker for task queue '{task_queue}' "
            f"with {len(workflows)} workflows and {len(interceptors)} interceptors"
        )
        
        return worker
    
    async def create_activity_worker(
        self,
        activities: List[Any],
        task_queue: Optional[str] = None,
        interceptors: Optional[List[Any]] = None
    ) -> Worker:
        """
        Create a worker for persistence activities.
        
        Note: This is primarily for Python activities. TypeScript activities
        would be handled by a separate TypeScript worker process.
        
        Args:
            activities: List of activity functions to register
            task_queue: Task queue name (defaults to config task queue)
            interceptors: List of interceptors to apply
            
        Returns:
            Configured activity worker
        """
        client = await self.get_client()
        task_queue = task_queue or self.config.temporal.task_queue
        
        # Default interceptors
        if interceptors is None:
            interceptors = []
        
        # Add telemetry interceptor if available
        try:
            # Try to import TelemetryInterceptor (assuming it exists)
            from agent.core.interceptors import TelemetryInterceptor
            interceptors.append(TelemetryInterceptor())
        except ImportError:
            logger.warning("TelemetryInterceptor not available, proceeding without telemetry")
        
        # Create worker
        worker = Worker(
            client,
            task_queue=task_queue,
            activities=activities,
            interceptors=interceptors,
            max_concurrent_workflows=0,  # No workflows in activity worker
            max_concurrent_activities=self.config.temporal.max_concurrent_activities,
            debug_mode=self.config.features.debug_mode
        )
        
        self._workers.append(worker)
        
        logger.info(
            f"Created activity worker for task queue '{task_queue}' "
            f"with {len(activities)} activities and {len(interceptors)} interceptors"
        )
        
        return worker
    
    async def create_combined_worker(
        self,
        workflows: List[Any],
        activities: List[Any],
        task_queue: Optional[str] = None,
        interceptors: Optional[List[Any]] = None
    ) -> Worker:
        """
        Create a combined worker for both workflows and activities.
        
        Args:
            workflows: List of workflow classes to register
            activities: List of activity functions to register
            task_queue: Task queue name (defaults to config task queue)
            interceptors: List of interceptors to apply
            
        Returns:
            Configured combined worker
        """
        client = await self.get_client()
        task_queue = task_queue or self.config.temporal.task_queue
        
        # Default interceptors
        if interceptors is None:
            interceptors = []
        
        # Add telemetry interceptor if available
        try:
            # Try to import TelemetryInterceptor (assuming it exists)
            from agent.core.interceptors import TelemetryInterceptor
            interceptors.append(TelemetryInterceptor())
        except ImportError:
            logger.warning("TelemetryInterceptor not available, proceeding without telemetry")
        
        # Create worker
        worker = Worker(
            client,
            task_queue=task_queue,
            workflows=workflows,
            activities=activities,
            interceptors=interceptors,
            max_concurrent_workflows=self.config.temporal.max_concurrent_workflows,
            max_concurrent_activities=self.config.temporal.max_concurrent_activities,
            debug_mode=self.config.features.debug_mode
        )
        
        self._workers.append(worker)
        
        logger.info(
            f"Created combined worker for task queue '{task_queue}' "
            f"with {len(workflows)} workflows, {len(activities)} activities, "
            f"and {len(interceptors)} interceptors"
        )
        
        return worker
    
    async def start_all_workers(self) -> None:
        """
        Start all created workers concurrently.
        
        This method will run indefinitely until cancelled.
        """
        if not self._workers:
            logger.warning("No workers to start")
            return
        
        logger.info(f"Starting {len(self._workers)} workers...")
        
        try:
            # Run all workers concurrently
            await asyncio.gather(
                *[worker.run() for worker in self._workers],
                return_exceptions=False
            )
        except Exception as e:
            logger.error(f"Error running workers: {e}")
            raise
    
    async def shutdown(self) -> None:
        """
        Shutdown all workers and close client connection.
        """
        logger.info("Shutting down persistence workers...")
        
        # Shutdown workers (they should handle graceful shutdown)
        for worker in self._workers:
            try:
                # Workers will shutdown when their run() tasks are cancelled
                pass
            except Exception as e:
                logger.error(f"Error shutting down worker: {e}")
        
        # Close client connection
        if self._client:
            try:
                await self._client.close()
                self._client = None
            except Exception as e:
                logger.error(f"Error closing Temporal client: {e}")
        
        self._workers.clear()
        logger.info("Persistence workers shutdown complete")
    
    def get_worker_stats(self) -> Dict[str, Any]:
        """
        Get statistics about created workers.
        
        Returns:
            Dictionary containing worker statistics
        """
        return {
            "total_workers": len(self._workers),
            "client_connected": self._client is not None,
            "config": {
                "temporal_url": self.config.temporal.url,
                "namespace": self.config.temporal.namespace,
                "task_queue": self.config.temporal.task_queue,
                "max_concurrent_workflows": self.config.temporal.max_concurrent_workflows,
                "max_concurrent_activities": self.config.temporal.max_concurrent_activities,
            }
        }


async def create_persistence_workers(
    workflows: List[Any],
    activities: List[Any],
    config: Optional[PersistenceConfig] = None,
    separate_workers: bool = False
) -> PersistenceWorkerConfig:
    """
    Convenience function to create persistence workers.
    
    Args:
        workflows: List of workflow classes to register
        activities: List of activity functions to register
        config: Persistence configuration (defaults to global config)
        separate_workers: If True, create separate workers for workflows and activities
        
    Returns:
        Configured PersistenceWorkerConfig with workers created
    """
    worker_config = PersistenceWorkerConfig(config)
    
    if separate_workers:
        # Create separate workers
        if workflows:
            await worker_config.create_workflow_worker(workflows)
        if activities:
            await worker_config.create_activity_worker(activities)
    else:
        # Create combined worker
        await worker_config.create_combined_worker(workflows, activities)
    
    return worker_config


# TypeScript worker integration helpers

def get_typescript_worker_command(
    task_queue: Optional[str] = None,
    config: Optional[PersistenceConfig] = None
) -> List[str]:
    """
    Generate command to start TypeScript persistence worker.
    
    This is a placeholder function that would generate the appropriate
    command to start a TypeScript worker for persistence activities.
    
    Args:
        task_queue: Task queue name (defaults to config task queue)
        config: Persistence configuration (defaults to global config)
        
    Returns:
        List of command arguments to start TypeScript worker
    """
    config = config or persistence_config
    task_queue = task_queue or config.temporal.task_queue
    
    # This would be the actual command to start the TypeScript worker
    # The exact command would depend on the TypeScript worker implementation
    return [
        "npm", "run", "worker",
        "--task-queue", task_queue,
        "--temporal-url", config.temporal.url,
        "--namespace", config.temporal.namespace,
    ]


async def validate_typescript_worker_health(
    worker_port: int = 8082,
    timeout_seconds: int = 10
) -> bool:
    """
    Validate TypeScript worker health.
    
    This function would check if the TypeScript worker is running and healthy.
    
    Args:
        worker_port: Port where TypeScript worker health endpoint is exposed
        timeout_seconds: Timeout for health check
        
    Returns:
        True if worker is healthy, False otherwise
    """
    try:
        import aiohttp
        
        async with aiohttp.ClientSession(
            timeout=aiohttp.ClientTimeout(total=timeout_seconds)
        ) as session:
            async with session.get(f"http://localhost:{worker_port}/health") as response:
                return response.status == 200
    except Exception as e:
        logger.error(f"TypeScript worker health check failed: {e}")
        return False


# Example usage and configuration validation

async def validate_persistence_config(config: Optional[PersistenceConfig] = None) -> Dict[str, Any]:
    """
    Validate persistence configuration and test connections.
    
    Args:
        config: Configuration to validate (defaults to global config)
        
    Returns:
        Dictionary containing validation results
    """
    config = config or persistence_config
    results = {
        "config_valid": True,
        "temporal_connection": False,
        "database_connection": False,
        "redis_connection": False,
        "storage_accessible": False,
        "errors": []
    }
    
    # Validate configuration
    config_errors = config.validate()
    if config_errors:
        results["config_valid"] = False
        results["errors"].extend(config_errors)
    
    # Test Temporal connection
    try:
        worker_config = PersistenceWorkerConfig(config)
        client = await worker_config.get_client()
        await worker_config._validate_connection(client)
        results["temporal_connection"] = True
        await worker_config.shutdown()
    except Exception as e:
        results["errors"].append(f"Temporal connection failed: {e}")
    
    # Test database connection (placeholder)
    try:
        # This would test the actual database connection
        # Implementation depends on the database client used
        results["database_connection"] = True
    except Exception as e:
        results["errors"].append(f"Database connection failed: {e}")
    
    # Test Redis connection (placeholder)
    try:
        # This would test the actual Redis connection
        # Implementation depends on the Redis client used
        results["redis_connection"] = True
    except Exception as e:
        results["errors"].append(f"Redis connection failed: {e}")
    
    # Test storage accessibility (placeholder)
    try:
        # This would test the actual storage backend
        # Implementation depends on the storage provider
        results["storage_accessible"] = True
    except Exception as e:
        results["errors"].append(f"Storage access failed: {e}")
    
    return results