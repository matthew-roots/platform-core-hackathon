"""
Temporal interceptors for automatic persistence and entity detection.

This package provides interceptors that automatically detect entities in 
workflow and activity outputs and track lifecycle events for persistence
without requiring code changes.

Usage:
    from agent.core.interceptors import create_persistence_interceptor_from_env
    
    # Create interceptor with environment configuration
    interceptor = create_persistence_interceptor_from_env()
    
    # Use with Temporal worker
    worker = Worker(
        client,
        task_queue="my-task-queue",
        workflows=[MyWorkflow],
        activities=[my_activity],
        interceptors=[interceptor]
    )
"""

from .persistence import (
    PersistenceInterceptor,
    PersistenceConfig,
    create_persistence_interceptor,
    create_persistence_interceptor_from_env,
    create_minimal_persistence_interceptor,
    create_entity_only_persistence_interceptor,
    create_debug_persistence_interceptor,
)

from .persistence_interceptor import (
    EntityDetectionResult,
    EntityDetector,
    PersistenceWorkflowInterceptor,
    PersistenceActivityInterceptor,
)

__all__ = [
    # Main interceptor and configuration
    "PersistenceInterceptor",
    "PersistenceConfig",
    
    # Factory functions
    "create_persistence_interceptor",
    "create_persistence_interceptor_from_env",
    "create_minimal_persistence_interceptor",
    "create_entity_only_persistence_interceptor",
    "create_debug_persistence_interceptor",
    
    # Core interceptor classes and utilities
    "EntityDetectionResult",
    "EntityDetector",
    "PersistenceWorkflowInterceptor",
    "PersistenceActivityInterceptor",
]

__version__ = "1.0.0"