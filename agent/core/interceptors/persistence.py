"""
Main persistence interceptor for configuring and creating persistence interceptors.

This module provides the main PersistenceInterceptor class that creates and
configures the workflow and activity interceptors for automatic entity detection
and lifecycle tracking.
"""

import logging
import os
from typing import Optional, Dict, Any, Union

from temporalio.worker import (
    ActivityInboundInterceptor,
    WorkflowInboundInterceptor,
    WorkflowOutboundInterceptor,
    WorkflowInterceptorClassInput,
    Interceptor,
)

from .persistence_interceptor import (
    PersistenceWorkflowInterceptor,
    PersistenceActivityInterceptor,
    PersistenceWorkflowOutboundInterceptor,
)


class PersistenceConfig:
    """
    Configuration for persistence interceptor functionality.

    Controls various aspects of entity detection and lifecycle tracking,
    including enabling/disabling features, setting batch sizes, and
    configuring timeouts.
    """

    def __init__(
        self,
        enabled: bool = True,
        entity_detection_enabled: bool = True,
        lifecycle_tracking_enabled: bool = True,
        persistence_workflow_id: str = "persistence-workflow",
        persistence_workflow_class: str = "PersistenceCollectorWorkflow",
        persistence_workflow_task_queue: str = "persistence-queue",
        batch_size: int = 100,
        batch_timeout_seconds: int = 30,
        max_entity_size_bytes: int = 50000,
        signal_timeout_seconds: int = 30,
        enable_debug_logging: bool = False,
        tenant_extraction_enabled: bool = True,
        safe_serialization_enabled: bool = True,
    ):
        """
        Initialize persistence configuration.

        Args:
            enabled: Whether persistence is enabled globally
            entity_detection_enabled: Whether to detect entities in outputs
            lifecycle_tracking_enabled: Whether to track lifecycle events
            persistence_workflow_id: ID of the persistence workflow to signal
            persistence_workflow_class: Name of the collector workflow class
            persistence_workflow_task_queue: Task queue for the collector workflow
            batch_size: Batch size for entity persistence
            batch_timeout_seconds: Timeout for batching entities
            max_entity_size_bytes: Maximum size for individual entities
            signal_timeout_seconds: Timeout for sending signals
            enable_debug_logging: Whether to enable debug logging
            tenant_extraction_enabled: Whether to extract tenant IDs
            safe_serialization_enabled: Whether to use safe serialization
        """
        self.enabled = enabled
        self.entity_detection_enabled = entity_detection_enabled
        self.lifecycle_tracking_enabled = lifecycle_tracking_enabled
        self.persistence_workflow_id = persistence_workflow_id
        self.persistence_workflow_class = persistence_workflow_class
        self.persistence_workflow_task_queue = persistence_workflow_task_queue
        self.batch_size = batch_size
        self.batch_timeout_seconds = batch_timeout_seconds
        self.max_entity_size_bytes = max_entity_size_bytes
        self.signal_timeout_seconds = signal_timeout_seconds
        self.enable_debug_logging = enable_debug_logging
        self.tenant_extraction_enabled = tenant_extraction_enabled
        self.safe_serialization_enabled = safe_serialization_enabled

    @classmethod
    def from_env(cls) -> "PersistenceConfig":
        """
        Create configuration from environment variables.

        Environment variables:
        - PERSISTENCE_ENABLED: Enable/disable persistence (default: true)
        - PERSISTENCE_ENTITY_DETECTION_ENABLED: Enable entity detection (default: true)
        - PERSISTENCE_LIFECYCLE_TRACKING_ENABLED: Enable lifecycle tracking (default: true)
        - PERSISTENCE_WORKFLOW_ID: Persistence workflow ID (default: persistence-workflow)
        - PERSISTENCE_BATCH_SIZE: Batch size (default: 100)
        - PERSISTENCE_BATCH_TIMEOUT: Batch timeout in seconds (default: 30)
        - PERSISTENCE_MAX_ENTITY_SIZE: Max entity size in bytes (default: 50000)
        - PERSISTENCE_SIGNAL_TIMEOUT: Signal timeout in seconds (default: 30)
        - PERSISTENCE_DEBUG_LOGGING: Enable debug logging (default: false)
        - PERSISTENCE_TENANT_EXTRACTION_ENABLED: Enable tenant extraction (default: true)
        - PERSISTENCE_SAFE_SERIALIZATION_ENABLED: Enable safe serialization (default: true)

        Returns:
            PersistenceConfig instance
        """

        def get_env_bool(key: str, default: bool) -> bool:
            value = os.getenv(key)
            if value is None:
                return default
            return value.lower() in ("true", "1", "yes", "on")

        def get_env_int(key: str, default: int) -> int:
            value = os.getenv(key)
            if value is None:
                return default
            try:
                return int(value)
            except ValueError:
                return default

        return cls(
            enabled=get_env_bool("PERSISTENCE_ENABLED", True),
            entity_detection_enabled=get_env_bool(
                "PERSISTENCE_ENTITY_DETECTION_ENABLED", True
            ),
            lifecycle_tracking_enabled=get_env_bool(
                "PERSISTENCE_LIFECYCLE_TRACKING_ENABLED", True
            ),
            persistence_workflow_id=os.getenv(
                "PERSISTENCE_WORKFLOW_ID", "persistence-workflow"
            ),
            persistence_workflow_class=os.getenv(
                "PERSISTENCE_WORKFLOW_CLASS", "PersistenceCollectorWorkflow"
            ),
            persistence_workflow_task_queue=os.getenv(
                "PERSISTENCE_WORKFLOW_TASK_QUEUE", "persistence-queue"
            ),
            batch_size=get_env_int("PERSISTENCE_BATCH_SIZE", 100),
            batch_timeout_seconds=get_env_int("PERSISTENCE_BATCH_TIMEOUT", 30),
            max_entity_size_bytes=get_env_int("PERSISTENCE_MAX_ENTITY_SIZE", 50000),
            signal_timeout_seconds=get_env_int("PERSISTENCE_SIGNAL_TIMEOUT", 30),
            enable_debug_logging=get_env_bool("PERSISTENCE_DEBUG_LOGGING", False),
            tenant_extraction_enabled=get_env_bool(
                "PERSISTENCE_TENANT_EXTRACTION_ENABLED", True
            ),
            safe_serialization_enabled=get_env_bool(
                "PERSISTENCE_SAFE_SERIALIZATION_ENABLED", True
            ),
        )

    def to_dict(self) -> Dict[str, Any]:
        """
        Convert configuration to dictionary.

        Returns:
            Configuration as dictionary
        """
        return {
            "enabled": self.enabled,
            "entity_detection_enabled": self.entity_detection_enabled,
            "lifecycle_tracking_enabled": self.lifecycle_tracking_enabled,
            "persistence_workflow_id": self.persistence_workflow_id,
            "persistence_workflow_class": self.persistence_workflow_class,
            "persistence_workflow_task_queue": self.persistence_workflow_task_queue,
            "batch_size": self.batch_size,
            "batch_timeout_seconds": self.batch_timeout_seconds,
            "max_entity_size_bytes": self.max_entity_size_bytes,
            "signal_timeout_seconds": self.signal_timeout_seconds,
            "enable_debug_logging": self.enable_debug_logging,
            "tenant_extraction_enabled": self.tenant_extraction_enabled,
            "safe_serialization_enabled": self.safe_serialization_enabled,
        }

    def validate(self) -> None:
        """
        Validate configuration values.

        Raises:
            ValueError: If configuration values are invalid
        """
        if self.batch_size <= 0:
            raise ValueError("batch_size must be positive")

        if self.batch_timeout_seconds <= 0:
            raise ValueError("batch_timeout_seconds must be positive")

        if self.max_entity_size_bytes <= 0:
            raise ValueError("max_entity_size_bytes must be positive")

        if self.signal_timeout_seconds <= 0:
            raise ValueError("signal_timeout_seconds must be positive")

        if not self.persistence_workflow_id.strip():
            raise ValueError("persistence_workflow_id cannot be empty")


class PersistenceInterceptor(Interceptor):
    """
    Main persistence interceptor that creates configured workflow and activity interceptors.

    This interceptor serves as the entry point for persistence functionality, creating
    and configuring the appropriate interceptors based on the provided configuration.

    Features:
    - Configurable enable/disable for different aspects of persistence
    - Safe error handling that never breaks main workflow execution
    - Environment-based configuration
    - Comprehensive logging and debugging support
    """

    def __init__(
        self,
        config: Optional[PersistenceConfig] = None,
        logger: Optional[logging.Logger] = None,
    ):
        """
        Initialize the persistence interceptor.

        Args:
            config: Persistence configuration (defaults to environment-based config)
            logger: Optional logger instance
        """
        self.config = config or PersistenceConfig.from_env()
        self.logger = logger or logging.getLogger(__name__)

        # Validate configuration
        try:
            self.config.validate()
        except ValueError as e:
            self.logger.error(f"Invalid persistence configuration: {e}")
            # Disable persistence if configuration is invalid
            self.config.enabled = False

        # Configure logging level
        if self.config.enable_debug_logging:
            self.logger.setLevel(logging.DEBUG)

        # Log configuration on initialization
        if self.config.enabled:
            self.logger.info(
                f"Persistence interceptor initialized with config: {self.config.to_dict()}"
            )
            print(
                f"🚀 PersistenceInterceptor.__init__ called with enabled={self.config.enabled}"
            )
        else:
            self.logger.info("Persistence interceptor is disabled")
            print("🚀 PersistenceInterceptor.__init__ called but DISABLED")

    def intercept_activity(
        self, next: ActivityInboundInterceptor
    ) -> ActivityInboundInterceptor:
        """
        Configure activity interception for persistence.

        Args:
            next: The next activity interceptor in the chain

        Returns:
            Activity interceptor instance or pass-through if disabled
        """
        if not self.config.enabled:
            self.logger.debug(
                "Persistence disabled, passing through activity interceptor"
            )
            return next

        self.logger.debug("Creating persistence activity interceptor instance")
        print("🎯 PersistenceInterceptor.intercept_activity called!")

        # Create and return the configured activity interceptor instance
        interceptor = ConfiguredPersistenceActivityInterceptor(
            next, self.config, self.logger
        )
        print(f"🎯 Returning activity interceptor instance: {interceptor}")
        return interceptor

    def workflow_interceptor_class(self, input: WorkflowInterceptorClassInput):
        """
        Configure workflow interception for persistence.

        Args:
            input: The workflow interceptor class input

        Returns:
            Workflow interceptor class or pass-through if disabled
        """
        if not self.config.enabled:
            self.logger.debug(
                "Persistence disabled, passing through workflow interceptor"
            )
            return None

        self.logger.debug("Creating persistence workflow interceptor class")
        print("🎯 PersistenceInterceptor.workflow_interceptor_class called!")

        config = self.config
        logger = self.logger

        class ConfiguredPersistenceWorkflowInterceptorWrapper(
            WorkflowInboundInterceptor
        ):
            """Wrapper that configures persistence workflow interceptor with outbound support."""

            def __init__(self, next_interceptor: WorkflowInboundInterceptor):
                # Initialize the next interceptor
                super().__init__(next_interceptor)
                # Create the inbound persistence interceptor
                self._persistence_interceptor = (
                    ConfiguredPersistenceWorkflowInterceptor(
                        next_interceptor, config, logger
                    )
                )

            async def execute_workflow(self, input):
                """Execute workflow through persistence interceptor."""
                return await self._persistence_interceptor.execute_workflow(input)

        # Create a second wrapper that adds the outbound interceptor
        # This follows the pattern from improved_interceptor.py
        class WorkflowInterceptorWithOutbound(
            ConfiguredPersistenceWorkflowInterceptorWrapper
        ):
            """Extended wrapper that includes the outbound interceptor."""

            def init(self, outbound: WorkflowOutboundInterceptor) -> None:
                """Initialize the interceptor with the outbound interceptor."""
                # Wrap the outbound interceptor with our custom one that injects metadata
                wrapped_outbound = PersistenceWorkflowOutboundInterceptor(
                    outbound, self._persistence_interceptor
                )
                # Pass the wrapped interceptor to the parent
                super().init(wrapped_outbound)

        return WorkflowInterceptorWithOutbound


class ConfiguredPersistenceWorkflowInterceptor(PersistenceWorkflowInterceptor):
    """
    Configured workflow interceptor that respects persistence configuration settings.
    """

    def __init__(
        self,
        next_interceptor: WorkflowInboundInterceptor,
        config: PersistenceConfig,
        logger: logging.Logger,
    ):
        super().__init__(next_interceptor)
        self.config = config
        self.logger = logger
        self.persistence_workflow_id = config.persistence_workflow_id

        # Configure entity detector with settings
        if hasattr(self.entity_detector, "MAX_SERIALIZATION_SIZE"):
            self.entity_detector.MAX_SERIALIZATION_SIZE = config.max_entity_size_bytes

    async def execute_workflow(self, input) -> Any:
        """
        Execute workflow with configuration-aware persistence.
        """
        # Check if lifecycle tracking is disabled
        if not self.config.lifecycle_tracking_enabled:
            self.logger.debug(
                "Lifecycle tracking disabled, executing workflow normally"
            )
            return await super(PersistenceWorkflowInterceptor, self).execute_workflow(
                input
            )

        # Check if entity detection is disabled but lifecycle tracking is enabled
        if not self.config.entity_detection_enabled:
            # Override entity detection to return empty results
            original_detect = self.entity_detector.detect_entities
            self.entity_detector.detect_entities = lambda *args, **kwargs: type(
                original_detect(*args, **kwargs)
            )(
                entities=[],
                total_count=0,
                entity_counts={},
                relationships=[],
                context={},
            )

        try:
            # Execute with full persistence functionality
            return await super().execute_workflow(input)
        finally:
            # Restore original entity detection if it was overridden
            if not self.config.entity_detection_enabled:
                self.entity_detector.detect_entities = original_detect

    def _extract_tenant_id(self, args: tuple) -> Optional[str]:
        """Extract tenant ID if enabled in configuration."""
        if not self.config.tenant_extraction_enabled:
            return None
        return super()._extract_tenant_id(args)


class ConfiguredPersistenceActivityInterceptor(PersistenceActivityInterceptor):
    """
    Configured activity interceptor that respects persistence configuration settings.
    """

    def __init__(
        self,
        next_interceptor: ActivityInboundInterceptor,
        config: PersistenceConfig,
        logger: logging.Logger,
    ):
        super().__init__(next_interceptor, config.persistence_workflow_id)
        self.config = config
        self.logger = logger

        # Configure entity detector with settings
        if hasattr(self.entity_detector, "MAX_SERIALIZATION_SIZE"):
            self.entity_detector.MAX_SERIALIZATION_SIZE = config.max_entity_size_bytes

    async def execute_activity(self, input) -> Any:
        """
        Execute activity with configuration-aware persistence.
        """
        # Add detailed configuration debugging
        print(f"🔧 ConfiguredPersistenceActivityInterceptor.execute_activity called")
        print(f"🔧 Config enabled: {self.config.enabled}")
        print(
            f"🔧 Config lifecycle_tracking_enabled: {self.config.lifecycle_tracking_enabled}"
        )
        print(
            f"🔧 Config entity_detection_enabled: {self.config.entity_detection_enabled}"
        )

        # Check if lifecycle tracking is disabled
        if not self.config.lifecycle_tracking_enabled:
            print(f"⚠️ Lifecycle tracking DISABLED - bypassing persistence interceptor!")
            self.logger.debug(
                "Lifecycle tracking disabled, executing activity normally"
            )
            return await super(PersistenceActivityInterceptor, self).execute_activity(
                input
            )

        print(
            f"✅ Lifecycle tracking ENABLED - proceeding with persistence interceptor"
        )

        # Check if entity detection is disabled but lifecycle tracking is enabled
        if not self.config.entity_detection_enabled:
            print(f"⚠️ Entity detection DISABLED - overriding entity detector")
            # Override entity detection to return empty results
            original_detect = self.entity_detector.detect_entities
            self.entity_detector.detect_entities = lambda *args, **kwargs: type(
                original_detect(*args, **kwargs)
            )(
                entities=[],
                total_count=0,
                entity_counts={},
                relationships=[],
                context={},
            )
        else:
            print(f"✅ Entity detection ENABLED")

        try:
            # Execute with full persistence functionality
            print(f"🔧 Calling parent PersistenceActivityInterceptor.execute_activity")
            return await super().execute_activity(input)
        finally:
            # Restore original entity detection if it was overridden
            if not self.config.entity_detection_enabled:
                self.entity_detector.detect_entities = original_detect

    def _extract_tenant_id(self, args: tuple) -> Optional[str]:
        """Extract tenant ID if enabled in configuration."""
        if not self.config.tenant_extraction_enabled:
            return None
        return super()._extract_tenant_id(args)


# Convenience functions for easy setup


def create_persistence_interceptor(
    enabled: bool = True,
    entity_detection_enabled: bool = True,
    lifecycle_tracking_enabled: bool = True,
    persistence_workflow_id: str = "persistence-workflow",
    **kwargs,
) -> PersistenceInterceptor:
    """
    Create a persistence interceptor with specified settings.

    Args:
        enabled: Whether persistence is enabled globally
        entity_detection_enabled: Whether to detect entities in outputs
        lifecycle_tracking_enabled: Whether to track lifecycle events
        persistence_workflow_id: ID of the persistence workflow to signal
        **kwargs: Additional configuration parameters

    Returns:
        Configured PersistenceInterceptor instance
    """
    config = PersistenceConfig(
        enabled=enabled,
        entity_detection_enabled=entity_detection_enabled,
        lifecycle_tracking_enabled=lifecycle_tracking_enabled,
        persistence_workflow_id=persistence_workflow_id,
        **kwargs,
    )

    return PersistenceInterceptor(config)


def create_persistence_interceptor_from_env() -> PersistenceInterceptor:
    """
    Create a persistence interceptor using environment-based configuration.

    Returns:
        Configured PersistenceInterceptor instance
    """
    return PersistenceInterceptor(PersistenceConfig.from_env())


def create_minimal_persistence_interceptor() -> PersistenceInterceptor:
    """
    Create a minimal persistence interceptor with basic settings.

    Only tracks lifecycle events, no entity detection.

    Returns:
        Minimal PersistenceInterceptor instance
    """
    config = PersistenceConfig(
        enabled=True,
        entity_detection_enabled=False,
        lifecycle_tracking_enabled=True,
        enable_debug_logging=False,
    )

    return PersistenceInterceptor(config)


def create_entity_only_persistence_interceptor() -> PersistenceInterceptor:
    """
    Create a persistence interceptor that only detects entities.

    No lifecycle tracking, only entity detection.

    Returns:
        Entity-only PersistenceInterceptor instance
    """
    config = PersistenceConfig(
        enabled=True,
        entity_detection_enabled=True,
        lifecycle_tracking_enabled=False,
        enable_debug_logging=False,
    )

    return PersistenceInterceptor(config)


def create_debug_persistence_interceptor() -> PersistenceInterceptor:
    """
    Create a persistence interceptor with debug logging enabled.

    Useful for development and troubleshooting.

    Returns:
        Debug-enabled PersistenceInterceptor instance
    """
    config = PersistenceConfig(
        enabled=True,
        entity_detection_enabled=True,
        lifecycle_tracking_enabled=True,
        enable_debug_logging=True,
    )

    return PersistenceInterceptor(config)
