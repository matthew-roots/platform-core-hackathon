"""
Persistence interceptors for Temporal workflows and activities.

This module provides interceptors that automatically detect entities in 
workflow and activity outputs and track lifecycle events for persistence.
"""

import logging
import uuid
from datetime import datetime
from typing import Any, Optional

from temporalio import workflow
from temporalio.worker import (
    ActivityInboundInterceptor,
    ExecuteActivityInput,
    WorkflowInboundInterceptor,
    ExecuteWorkflowInput,
    WorkflowOutboundInterceptor,
    StartActivityInput,
)
from temporalio.common import RetryPolicy
from temporalio.exceptions import TemporalError

from .detection import EntityDetector, EntityContext


class PersistenceWorkflowInterceptor(WorkflowInboundInterceptor):
    """
    Workflow interceptor that tracks workflow lifecycle events and detects entities.
    """
    
    def __init__(self, next_interceptor: WorkflowInboundInterceptor):
        super().__init__(next_interceptor)
        self.logger = workflow.logger
        self.entity_detector = EntityDetector(self.logger)
        self.flow_execution_id: Optional[str] = None
        self.organization_id: Optional[str] = None
    
    async def execute_workflow(self, input: ExecuteWorkflowInput) -> Any:
        """
        Intercept workflow execution to track lifecycle and detect entities.
        """
        workflow_info = workflow.info()
        
        # Generate flow_execution_id and extract organization_id for this workflow execution
        self.flow_execution_id = str(uuid.uuid4())
        self.organization_id = self._extract_organization_id(input.args)
        
        # Also get the extracted organization_id for backward compatibility
        organization_id = self.organization_id
        
        # Log workflow start
        self.logger.info(
            f"Starting workflow {workflow_info.workflow_type} "
            f"(id: {workflow_info.workflow_id}, run: {workflow_info.run_id})"
        )
        
        # Send workflow start signal to persistence workflow
        await self._send_lifecycle_signal(
            event_type="workflow_start",
            workflow_id=workflow_info.workflow_id,
            run_id=workflow_info.run_id,
            organization_id=organization_id,
            flow_execution_id=self.flow_execution_id,
            data={
                "workflow_type": workflow_info.workflow_type,
                "task_queue": workflow_info.task_queue,
                "input_args": input.args if input.args else [],
            }
        )
        
        try:
            # Execute the actual workflow
            result = await super().execute_workflow(input)
            
            # Detect entities in the result
            entities = self.entity_detector.detect_entities(result)
            
            if entities:
                # Prepare entities for persistence
                context = EntityContext(
                    workflow_id=workflow_info.workflow_id,
                    run_id=workflow_info.run_id,
                    organization_id=organization_id,
                    flow_execution_id=self.flow_execution_id,
                    timestamp=datetime.utcnow()
                )
                prepared_entities = self.entity_detector.prepare_for_persistence(
                    entities, context
                )
                
                # Send entities to persistence workflow
                await self._send_entities_signal(prepared_entities, context)
            
            # Send workflow completion signal
            await self._send_lifecycle_signal(
                event_type="workflow_complete",
                workflow_id=workflow_info.workflow_id,
                run_id=workflow_info.run_id,
                organization_id=organization_id,
                flow_execution_id=self.flow_execution_id,
                data={
                    "result": result,
                    "entities_count": len(entities) if entities else 0,
                }
            )
            
            return result
            
        except Exception as error:
            # Send workflow error signal
            await self._send_lifecycle_signal(
                event_type="workflow_error",
                workflow_id=workflow_info.workflow_id,
                run_id=workflow_info.run_id,
                organization_id=organization_id,
                flow_execution_id=self.flow_execution_id,
                data={
                    "error": str(error),
                    "error_type": type(error).__name__,
                }
            )
            raise
    
    def _extract_organization_id(self, args: tuple) -> Optional[str]:
        """Extract organization ID from workflow arguments."""
        if not args:
            return None
        
        # Check first argument for tenant ID
        if args and hasattr(args[0], '__dict__'):
            return self.entity_detector.extract_tenant_id(args[0].__dict__)
        elif args and isinstance(args[0], dict):
            return self.entity_detector.extract_tenant_id(args[0])
        
        return None
    
    async def _send_lifecycle_signal(
        self,
        event_type: str,
        workflow_id: str,
        run_id: str,
        tenant_id: Optional[str],
        flow_execution_id: Optional[str],
        data: dict
    ) -> None:
        """Send lifecycle event signal to persistence workflow."""
        try:
            signal_data = {
                "event_type": event_type,
                "workflow_id": workflow_id,
                "run_id": run_id,
                "tenant_id": tenant_id,
                "flow_execution_id": flow_execution_id,
                "timestamp": datetime.utcnow().isoformat(),
                "data": data,
            }
            
            # Signal the persistence workflow (fire-and-forget)
            await workflow.execute_local_activity(
                self._signal_persistence_workflow,
                args=["lifecycle_event", signal_data],
                start_to_close_timeout=workflow.info().workflow_execution_timeout or 30,
                retry_policy=RetryPolicy(maximum_attempts=3)
            )
            
        except Exception as e:
            self.logger.warning(f"Failed to send lifecycle signal: {e}")
    
    async def _send_entities_signal(
        self,
        entities: list,
        context: EntityContext
    ) -> None:
        """Send detected entities signal to persistence workflow."""
        try:
            signal_data = {
                "entities": [
                    {
                        "entity_type": entity.entity_type,
                        "entity_id": entity.entity_id,
                        "data": entity.data,
                        "parent_id": entity.parent_id,
                        "parent_type": entity.parent_type,
                    }
                    for entity in entities
                ],
                "context": {
                    "workflow_id": context.workflow_id,
                    "run_id": context.run_id,
                    "tenant_id": context.tenant_id,
                    "flow_execution_id": context.flow_execution_id,
                    "timestamp": context.timestamp.isoformat() if context.timestamp else None,
                }
            }
            
            # Signal the persistence workflow (fire-and-forget)
            await workflow.execute_local_activity(
                self._signal_persistence_workflow,
                args=["entities_detected", signal_data],
                start_to_close_timeout=workflow.info().workflow_execution_timeout or 30,
                retry_policy=RetryPolicy(maximum_attempts=3)
            )
            
        except Exception as e:
            self.logger.warning(f"Failed to send entities signal: {e}")
    
    @staticmethod
    async def _signal_persistence_workflow(signal_name: str, signal_data: dict) -> None:
        """Local activity to signal the persistence workflow."""
        # This will be implemented as a local activity
        # For now, just log the signal
        workflow.logger.info(f"Would send signal {signal_name} with data: {signal_data}")


class PersistenceActivityInterceptor(ActivityInboundInterceptor):
    """
    Activity interceptor that tracks activity lifecycle events and detects entities.
    """
    
    def __init__(self, next_interceptor: ActivityInboundInterceptor):
        super().__init__(next_interceptor)
        self.logger = logging.getLogger(__name__)
        self.entity_detector = EntityDetector(self.logger)
    
    async def execute_activity(self, input: ExecuteActivityInput) -> Any:
        """
        Intercept activity execution to track lifecycle and detect entities.
        """
        from temporalio import activity
        
        activity_info = activity.info()
        organization_id = self._extract_organization_id(input.args)
        flow_execution_id = self._extract_flow_execution_id(input.args)
        
        # Log activity start
        self.logger.info(
            f"Starting activity {activity_info.activity_type} "
            f"(id: {activity_info.activity_id})"
        )
        
        # Send activity start signal
        await self._send_lifecycle_signal(
            event_type="activity_start",
            workflow_id=activity_info.workflow_id,
            run_id=activity_info.workflow_run_id,
            activity_id=activity_info.activity_id,
            activity_type=activity_info.activity_type,
            organization_id=organization_id,
            flow_execution_id=flow_execution_id,
            data={
                "task_queue": activity_info.task_queue,
                "input_args": input.args if input.args else [],
            }
        )
        
        try:
            # Execute the actual activity
            result = await super().execute_activity(input)
            
            # Detect entities in the result
            entities = self.entity_detector.detect_entities(result)
            
            if entities:
                # Prepare entities for persistence
                context = EntityContext(
                    workflow_id=activity_info.workflow_id,
                    run_id=activity_info.workflow_run_id,
                    activity_id=activity_info.activity_id,
                    activity_type=activity_info.activity_type,
                    organization_id=organization_id,
                    flow_execution_id=flow_execution_id,
                    timestamp=datetime.utcnow()
                )
                prepared_entities = self.entity_detector.prepare_for_persistence(
                    entities, context
                )
                
                # Send entities signal
                await self._send_entities_signal(prepared_entities, context)
            
            # Send activity completion signal
            await self._send_lifecycle_signal(
                event_type="activity_complete",
                workflow_id=activity_info.workflow_id,
                run_id=activity_info.workflow_run_id,
                activity_id=activity_info.activity_id,
                activity_type=activity_info.activity_type,
                organization_id=organization_id,
                flow_execution_id=flow_execution_id,
                data={
                    "result": result,
                    "entities_count": len(entities) if entities else 0,
                }
            )
            
            return result
            
        except Exception as error:
            # Send activity error signal
            await self._send_lifecycle_signal(
                event_type="activity_error",
                workflow_id=activity_info.workflow_id,
                run_id=activity_info.workflow_run_id,
                activity_id=activity_info.activity_id,
                activity_type=activity_info.activity_type,
                organization_id=organization_id,
                flow_execution_id=flow_execution_id,
                data={
                    "error": str(error),
                    "error_type": type(error).__name__,
                }
            )
            raise
    
    def _extract_organization_id(self, args: tuple) -> Optional[str]:
        """Extract organization ID from activity arguments."""
        if not args:
            return None
        
        # First check for injected tenant_id in dict args
        if args and isinstance(args[0], dict) and "_tenant_id" in args[0]:
            return args[0]["_tenant_id"]
        
        # Check if appended as separate arguments (last two args should be flow_execution_id, tenant_id)
        if len(args) >= 2 and isinstance(args[-1], str):
            return args[-1]
        
        # Fallback to original extraction logic
        if args and hasattr(args[0], '__dict__'):
            return self.entity_detector.extract_tenant_id(args[0].__dict__)
        elif args and isinstance(args[0], dict):
            return self.entity_detector.extract_tenant_id(args[0])
        
        return None
    
    def _extract_flow_execution_id(self, args: tuple) -> Optional[str]:
        """Extract flow_execution_id from activity arguments."""
        if not args:
            return None
        
        # First check for injected flow_execution_id in dict args
        if args and isinstance(args[0], dict) and "_flow_execution_id" in args[0]:
            return args[0]["_flow_execution_id"]
        
        # Check if appended as separate arguments (second to last arg should be flow_execution_id)
        if len(args) >= 2 and isinstance(args[-2], str):
            return args[-2]
        
        return None
    
    async def _send_lifecycle_signal(
        self,
        event_type: str,
        workflow_id: str,
        run_id: str,
        activity_id: str,
        activity_type: str,
        tenant_id: Optional[str],
        flow_execution_id: Optional[str],
        data: dict
    ) -> None:
        """Send lifecycle event signal to persistence workflow."""
        try:
            # Import here to avoid circular import
            from temporalio.client import Client
            import os
            
            # Get client connection (this is a simplified approach)
            # In a real implementation, you'd want to reuse the client
            TEMPORAL_CLUSTER_URL = os.getenv("TEMPORAL_CLUSTER_URL", "localhost:7233")
            client = await Client.connect(TEMPORAL_CLUSTER_URL)
            
            signal_data = {
                "event_type": event_type,
                "workflow_id": workflow_id,
                "run_id": run_id,
                "activity_id": activity_id,
                "activity_type": activity_type,
                "tenant_id": tenant_id,
                "flow_execution_id": flow_execution_id,
                "timestamp": datetime.utcnow().isoformat(),
                "data": data,
            }
            
            # Try to signal the persistence workflow
            persistence_workflow_id = os.getenv(
                "PERSISTENCE_WORKFLOW_ID", 
                "persistence-workflow"
            )
            
            try:
                handle = client.get_workflow_handle(persistence_workflow_id)
                await handle.signal("lifecycle_event", signal_data)
            except Exception as signal_error:
                self.logger.debug(f"Could not signal persistence workflow: {signal_error}")
            
            await client.close()
            
        except Exception as e:
            self.logger.warning(f"Failed to send lifecycle signal: {e}")
    
    async def _send_entities_signal(
        self,
        entities: list,
        context: EntityContext
    ) -> None:
        """Send detected entities signal to persistence workflow."""
        try:
            # Import here to avoid circular import
            from temporalio.client import Client
            import os
            
            # Get client connection
            TEMPORAL_CLUSTER_URL = os.getenv("TEMPORAL_CLUSTER_URL", "localhost:7233")
            client = await Client.connect(TEMPORAL_CLUSTER_URL)
            
            signal_data = {
                "entities": [
                    {
                        "entity_type": entity.entity_type,
                        "entity_id": entity.entity_id,
                        "data": entity.data,
                        "parent_id": entity.parent_id,
                        "parent_type": entity.parent_type,
                    }
                    for entity in entities
                ],
                "context": {
                    "workflow_id": context.workflow_id,
                    "run_id": context.run_id,
                    "activity_id": context.activity_id,
                    "activity_type": context.activity_type,
                    "tenant_id": context.tenant_id,
                    "flow_execution_id": context.flow_execution_id,
                    "timestamp": context.timestamp.isoformat() if context.timestamp else None,
                }
            }
            
            # Try to signal the persistence workflow
            persistence_workflow_id = os.getenv(
                "PERSISTENCE_WORKFLOW_ID", 
                "persistence-workflow"
            )
            
            try:
                handle = client.get_workflow_handle(persistence_workflow_id)
                await handle.signal("entities_detected", signal_data)
            except Exception as signal_error:
                self.logger.debug(f"Could not signal persistence workflow: {signal_error}")
            
            await client.close()
            
        except Exception as e:
            self.logger.warning(f"Failed to send entities signal: {e}")


class PersistenceWorkflowOutboundInterceptor(WorkflowOutboundInterceptor):
    """
    Workflow outbound interceptor for activity calls to detect entities in activity results.
    """
    
    def __init__(self, next_interceptor: WorkflowOutboundInterceptor, inbound_interceptor: 'PersistenceWorkflowInterceptor'):
        super().__init__(next_interceptor)
        self.logger = workflow.logger
        self.entity_detector = EntityDetector(self.logger)
        self.inbound_interceptor = inbound_interceptor
    
    async def start_activity(self, input: StartActivityInput) -> Any:
        """
        Intercept activity start to inject flow_execution_id and tenant_id into inputs.
        """
        workflow_info = workflow.info()
        
        try:
            # Inject flow_execution_id and tenant_id into activity input
            if self.inbound_interceptor.flow_execution_id or self.inbound_interceptor.tenant_id:
                # Get the original args and inject the IDs
                original_args = input.args or []
                
                # Create enhanced args with injected IDs
                enhanced_args = list(original_args)
                
                # Add flow_execution_id and tenant_id as additional parameters
                # If the first arg is a dict, merge them in; otherwise append as new args
                if enhanced_args and isinstance(enhanced_args[0], dict):
                    # Merge into existing dict argument
                    enhanced_args[0] = {
                        **enhanced_args[0],
                        "_flow_execution_id": self.inbound_interceptor.flow_execution_id,
                        "_tenant_id": self.inbound_interceptor.tenant_id,
                    }
                else:
                    # Append as separate arguments
                    enhanced_args.extend([
                        self.inbound_interceptor.flow_execution_id,
                        self.inbound_interceptor.tenant_id,
                    ])
                
                # Create new input with enhanced args
                enhanced_input = input._replace(args=enhanced_args)
                result = await super().start_activity(enhanced_input)
            else:
                # No IDs to inject, proceed normally
                result = await super().start_activity(input)
            
            return result
            
        except Exception as error:
            self.logger.warning(f"Activity {input.activity} failed: {error}")
            raise