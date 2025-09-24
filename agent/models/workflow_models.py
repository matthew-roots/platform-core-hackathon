"""
Python models for workflow execution that match the Prisma schema and event formats.

These models are used for event data publishing, not direct database operations.
Database operations are handled by TypeScript event consumers using Prisma.
"""

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class ExecutionStatus(str, Enum):
    """Workflow execution status enum matching TypeScript event consumer expectations."""
    
    PENDING = "PENDING"
    RUNNING = "RUNNING" 
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"
    TIMEOUT = "TIMEOUT"


class LineageNodeType(str, Enum):
    """Lineage node types matching Prisma schema."""
    
    DOCUMENT = "DOCUMENT"
    FLOW = "FLOW"
    AGENT = "AGENT"
    ARTIFACT = "ARTIFACT"
    FIELD = "FIELD"


class WorkflowSpecification(BaseModel):
    """Serverless Workflow 1.0.0 specification structure."""
    
    id: str
    name: str
    version: str = "1.0.0"
    description: Optional[str] = None
    start: str
    states: Dict[str, Any]
    functions: Optional[List[Dict[str, Any]]] = None
    events: Optional[List[Dict[str, Any]]] = None
    constants: Optional[Dict[str, Any]] = None
    secrets: Optional[List[str]] = None
    extensions: Optional[List[Dict[str, Any]]] = None


class TemporalConfig(BaseModel):
    """Temporal-specific configuration for workflow execution."""
    
    task_queue: str = "default"
    workflow_id_prefix: Optional[str] = None
    workflow_execution_timeout: Optional[str] = None
    workflow_run_timeout: Optional[str] = None
    workflow_task_timeout: Optional[str] = None
    retry_policy: Optional[Dict[str, Any]] = None
    cron_schedule: Optional[str] = None


class FrontendConfig(BaseModel):
    """Frontend configuration for workflow UI display."""
    
    icon: Optional[str] = None
    category: Optional[str] = None
    tags: Optional[List[str]] = None
    color: Optional[str] = None
    display_name: Optional[str] = None
    description: Optional[str] = None


class FlowModel(BaseModel):
    """
    Flow model matching the Prisma Flow schema.
    Used for event publishing, not direct database operations.
    """
    
    id: str
    tenant_id: str = Field(alias="tenantId")
    project_id: Optional[str] = Field(alias="projectId", default=None)
    name: str
    current_version: int = Field(alias="currentVersion", default=1)
    description: Dict[str, Any]  # Complete workflow specification as dict
    created_at: datetime = Field(alias="createdAt", default_factory=datetime.utcnow)
    created_by: str = Field(alias="createdBy")
    updated_at: Optional[datetime] = Field(alias="updatedAt", default=None)
    updated_by: Optional[str] = Field(alias="updatedBy", default=None)
    deleted_at: Optional[datetime] = Field(alias="deletedAt", default=None)
    deleted_by: Optional[str] = Field(alias="deletedBy", default=None)

    class Config:
        populate_by_name = True


class FlowExecutionModel(BaseModel):
    """
    Flow execution model for event publishing.
    Maps to the Run model in the Prisma schema via event consumers.
    """
    
    execution_id: str = Field(alias="executionId")
    flow_id: str = Field(alias="flowId")
    version_id: str = Field(alias="versionId")  # Maps to flowVersion in Run model
    status: ExecutionStatus
    input_data: Optional[Dict[str, Any]] = Field(alias="input", default=None)
    output_data: Optional[Dict[str, Any]] = Field(alias="output", default=None)
    error: Optional[Dict[str, Any]] = None
    started_at: Optional[datetime] = Field(alias="startedAt", default=None)
    completed_at: Optional[datetime] = Field(alias="completedAt", default=None)
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_by: str = Field(alias="createdBy")

    class Config:
        populate_by_name = True


class RunStateModel(BaseModel):
    """
    Run state model for tracking workflow state execution.
    Maps to RunState in Prisma schema.
    """
    
    id: str
    run_id: str = Field(alias="runId")
    name: str
    description: Dict[str, Any]  # State data as dict
    is_initial: bool = Field(alias="isInitial", default=False)
    current_version: int = Field(alias="currentVersion", default=1)
    created_at: datetime = Field(alias="createdAt", default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True


class AuditEventModel(BaseModel):
    """
    Audit event model for event publishing.
    Maps to AuditEvent in Prisma schema via event consumers.
    """
    
    entity_id: str = Field(alias="entityId")
    entity_type: LineageNodeType = Field(alias="entityType")
    event_type: str = Field(alias="eventType")
    user_id: str = Field(alias="userId")
    details: Dict[str, Any] = Field(default_factory=dict)
    metadata: Dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True


class LineageEdgeModel(BaseModel):
    """
    Lineage edge model for data lineage tracking.
    Maps to LineageEdge in Prisma schema via event consumers.
    """
    
    source_id: str = Field(alias="sourceId")
    source_type: LineageNodeType = Field(alias="sourceType")
    target_id: str = Field(alias="targetId")
    target_type: LineageNodeType = Field(alias="targetType")
    relationship: str
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_by: str = Field(alias="createdBy")
    created_at: datetime = Field(alias="createdAt", default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True


class WorkflowExecutionContext(BaseModel):
    """
    Context for workflow execution containing all relevant identifiers and metadata.
    Used throughout the workflow execution for event publishing.
    """
    
    execution_id: str
    flow_id: str
    version_id: str
    org_id: str = Field(alias="orgId")
    tenant_id: str = Field(alias="tenantId")
    project_id: Optional[str] = Field(alias="projectId", default=None)
    agent_id: Optional[str] = Field(alias="agentId", default=None)
    workspace_id: Optional[str] = Field(alias="workspaceId", default=None)
    created_by: str = Field(alias="createdBy")
    started_at: datetime = Field(alias="startedAt", default_factory=datetime.utcnow)
    input_data: Optional[Dict[str, Any]] = Field(alias="input", default=None)
    metadata: Dict[str, Any] = Field(default_factory=dict)

    class Config:
        populate_by_name = True


class ActionExecutionResult(BaseModel):
    """Result of an action execution for event publishing."""
    
    action_name: str
    action_type: str
    success: bool
    input_data: Optional[Dict[str, Any]] = None
    output_data: Optional[Dict[str, Any]] = None
    error: Optional[Dict[str, Any]] = None
    duration_ms: Optional[int] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class StateExecutionResult(BaseModel):
    """Result of a state execution for event publishing."""
    
    state_name: str
    state_type: str
    success: bool
    state_data: Optional[Dict[str, Any]] = None
    error: Optional[Dict[str, Any]] = None
    duration_ms: Optional[int] = None
    actions_executed: List[ActionExecutionResult] = Field(default_factory=list)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class WorkflowExecutionResult(BaseModel):
    """Complete workflow execution result for event publishing."""
    
    execution_id: str
    flow_id: str
    status: ExecutionStatus
    started_at: datetime
    completed_at: Optional[datetime] = None
    input_data: Optional[Dict[str, Any]] = None
    output_data: Optional[Dict[str, Any]] = None
    error: Optional[Dict[str, Any]] = None
    states_executed: List[StateExecutionResult] = Field(default_factory=list)
    duration_ms: Optional[int] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class ArtifactModel(BaseModel):
    """Model for artifacts created during workflow execution."""
    
    artifact_id: str
    artifact_type: str
    execution_id: str
    flow_id: str
    org_id: str
    created_by: str
    artifact_data: Dict[str, Any]
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=datetime.utcnow)


# Utility functions for model conversion

def create_execution_context(
    execution_id: str,
    flow_id: str,
    version_id: str,
    org_id: str,
    tenant_id: str,
    created_by: str,
    project_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    workspace_id: Optional[str] = None,
    input_data: Optional[Dict[str, Any]] = None,
    metadata: Optional[Dict[str, Any]] = None
) -> WorkflowExecutionContext:
    """Create a workflow execution context."""
    return WorkflowExecutionContext(
        execution_id=execution_id,
        flow_id=flow_id,
        version_id=version_id,
        org_id=org_id,
        tenant_id=tenant_id,
        project_id=project_id,
        agent_id=agent_id,
        workspace_id=workspace_id,
        created_by=created_by,
        input=input_data,
        metadata=metadata or {}
    )


def create_audit_event(
    entity_id: str,
    entity_type: LineageNodeType,
    event_type: str,
    user_id: str,
    details: Optional[Dict[str, Any]] = None,
    metadata: Optional[Dict[str, Any]] = None
) -> AuditEventModel:
    """Create an audit event model."""
    return AuditEventModel(
        entity_id=entity_id,
        entity_type=entity_type,
        event_type=event_type,
        user_id=user_id,
        details=details or {},
        metadata=metadata or {}
    )


def create_lineage_edge(
    source_id: str,
    source_type: LineageNodeType,
    target_id: str,
    target_type: LineageNodeType,
    relationship: str,
    created_by: str,
    metadata: Optional[Dict[str, Any]] = None
) -> LineageEdgeModel:
    """Create a lineage edge model."""
    return LineageEdgeModel(
        source_id=source_id,
        source_type=source_type,
        target_id=target_id,
        target_type=target_type,
        relationship=relationship,
        created_by=created_by,
        metadata=metadata or {}
    )