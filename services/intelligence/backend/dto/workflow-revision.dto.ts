/**
 * Workflow Revision DTOs
 * Data Transfer Objects for workflow revision tracking and history
 */

export interface WorkflowRevisionInfoDto {
  id: string;
  version: number;
  currentVersion?: number;
  generatedAt: string;
  triggerMessage: string;
  specification: Record<string, any>;
  changes: string[];
  refinementNotes?: string;
  parentVersion?: number;
  hash: string;
  metadata: {
    source: 'initial' | 'refinement' | 'regeneration';
    llmModel?: string;
    processingTime?: number;
    userIntent?: string;
    confidence?: number;
  };
}

export interface WorkflowRevisionDiffDto {
  version: number;
  parentVersion?: number;
  added: string[];
  modified: string[];
  removed: string[];
  summary: string;
}

export interface WorkflowVersionInfoDto {
  currentVersion: number;
  totalVersions: number;
  hasUnsavedChanges: boolean;
  lastModifiedAt: string;
  workflowId?: string;
  revisionHistory?: WorkflowRevisionInfoDto[];
}

export interface CurrentWorkflowStateDto {
  workflowId?: string;
  specification: Record<string, any>;
  versionInfo: WorkflowVersionInfoDto;
  lockInfo?: {
    isLocked: boolean;
    lockedBy?: string;
    lockedAt?: string;
    expiresAt?: string;
    canModify: boolean;
  };
  metadata?: {
    name?: string;
    description?: string;
    organizationId: string;
    projectId?: string;
    ownerId: string;
    status?: 'draft' | 'active' | 'inactive' | 'deprecated';
    createdAt?: string;
    updatedAt?: string;
    createdBy?: string;
    updatedBy?: string;
  };
}
