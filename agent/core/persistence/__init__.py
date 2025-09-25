"""
Persistence package for automatic entity detection and lifecycle tracking.

This package provides interceptors that automatically detect entities in 
workflow and activity outputs and track lifecycle events for persistence
without requiring code changes.

Usage:
    from agent.core.persistence import setup_persistence
    
    # Setup with default configuration
    interceptor = setup_persistence()
    
    # Use with Temporal worker
    worker = Worker(
        client,
        task_queue="my-task-queue",
        workflows=[MyWorkflow],
        activities=[my_activity],
        interceptors=[interceptor]
    )
"""

from .detection import EntityDetector, EntityContext, DetectedEntity
from .interceptor import (
    PersistenceWorkflowInterceptor,
    PersistenceActivityInterceptor,
    PersistenceWorkflowOutboundInterceptor,
)
from .register import (
    PersistenceInterceptor,
    PersistenceConfig,
    register_persistence_interceptor,
    setup_persistence,
)
from .utils import (
    create_artifact,
    fetch_artifact,
    fetch_artifact_json,
    checkpoint,
    bulk_create_artifacts,
    delete_artifact,
    create_json_artifact,
    create_text_artifact,
    create_binary_artifact,
    ArtifactMetadata,
)
from .worker_utils import (
    PersistenceHelper,
    configure_persistence,
    get_persistence_helper,
    with_persistence,
)

__all__ = [
    # Detection utilities
    "EntityDetector",
    "EntityContext", 
    "DetectedEntity",
    
    # Interceptor classes
    "PersistenceWorkflowInterceptor",
    "PersistenceActivityInterceptor", 
    "PersistenceWorkflowOutboundInterceptor",
    
    # Registration and configuration
    "PersistenceInterceptor",
    "PersistenceConfig",
    "register_persistence_interceptor",
    "setup_persistence",
    
    # Artifact management utilities
    "create_artifact",
    "fetch_artifact",
    "fetch_artifact_json",
    "checkpoint",
    "bulk_create_artifacts",
    "delete_artifact",
    "create_json_artifact",
    "create_text_artifact",
    "create_binary_artifact",
    "ArtifactMetadata",
    
    # Worker integration utilities
    "PersistenceHelper",
    "configure_persistence",
    "get_persistence_helper",
    "with_persistence",
]

__version__ = "1.0.0"