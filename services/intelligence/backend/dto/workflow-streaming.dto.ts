/**
 * DTOs for Streaming Workflow Generation
 */

export enum StreamingMessageType {
  TEXT = 'text',
  WORKFLOW_CHUNK = 'workflow_chunk',
  WORKFLOW_COMPLETE = 'workflow_complete',
  ERROR = 'error',
  PROGRESS = 'progress'
}

export interface WorkflowStreamChunk {
  type: StreamingMessageType;
  sequence: number;
  timestamp: number;

  // For text streaming
  textDelta?: string;
  textContent?: string;

  // For workflow chunks
  workflowChunk?: {
    type: 'metadata' | 'skeleton' | 'state' | 'function' | 'error_handling' | 'validation' | 'complete';
    data: any;
    partialSpec?: any;
    completeness: number;
    phase: string;
  };

  // For progress updates
  progress?: {
    phase: string;
    percentage: number;
    message: string;
  };

  // Error information
  error?: {
    code: string;
    message: string;
    recoverable: boolean;
  };

  // Control flags
  finished: boolean;
  hasMore: boolean;
}

export interface StreamingWorkflowState {
  sessionId: string;
  currentPhase: string;
  completeness: number;
  partialSpec: any;
  chunks: WorkflowStreamChunk[];
  errors: any[];
  startTime: number;
  lastUpdateTime: number;
  revisionInfo?: {
    version: number;
    parentVersion?: number;
    changes: string[];
    isIncremental: boolean;
    baseWorkflow?: any; // Original workflow being refined
    targetVersion?: number;
    preservedElements?: string[];
    modifiedElements?: string[];
  };
}

export interface WorkflowStreamingRequestDto {
  sessionId: string;
  organizationId: string;
  userId: string;
  message: string;
  conversationStep: string;
  currentWorkflow?: {
    workflowId?: string;
    specification: Record<string, any>;
    versionInfo: {
      currentVersion: number;
      totalVersions: number;
      hasUnsavedChanges: boolean;
      lastModifiedAt: string;
    };
    lockInfo?: {
      isLocked: boolean;
      canModify: boolean;
    };
    metadata?: {
      name?: string;
      description?: string;
      organizationId: string;
      projectId?: string;
      ownerId: string;
    };
  };
  refinementContext?: {
    isIncremental?: boolean;
    preserveElements?: string[];
    changeDescription?: string;
  };
}

export interface WorkflowStreamingResponseDto {
  type: 'workflow_stream';
  sessionId: string;
  requestId: string;
  chunk: WorkflowStreamChunk;
  revisionContext?: {
    isRefinement: boolean;
    baseWorkflowId?: string;
    baseVersion?: number;
    targetVersion?: number;
    changeType: 'create' | 'refine' | 'regenerate' | 'validate';
  };
}
