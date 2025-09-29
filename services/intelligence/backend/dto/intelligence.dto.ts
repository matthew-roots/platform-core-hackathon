/**
 * Intelligence Service DTOs
 * Data Transfer Objects matching the LangGraph client interface requirements
 */

import type { CurrentWorkflowStateDto, WorkflowRevisionInfoDto } from "./workflow-revision.dto";

// Request DTOs

export interface ProcessContextDto {
  currentWorkflow?: CurrentWorkflowStateDto; // Current workflow state with revision info
  conversationHistory?: Array<{ role: string; content: string; timestamp?: string }>;
  projectId?: string;
  metadata?: Record<string, any>;
  source?: string;
  timestamp?: string;
  preferences?: {
    detailed_explanations?: boolean;
    include_code_examples?: boolean;
  };
  // Enhanced refinement context for workflow refinements
  refinementContext?: {
    targetVersion?: number; // Target version for refinement
    baseRevision?: WorkflowRevisionInfoDto; // Base revision being refined
    changeDescription?: string; // Description of intended changes
    preserveExisting?: boolean; // Whether to preserve existing workflow structure
    isIncremental?: boolean; // Whether this is an incremental refinement vs full regeneration
  };
}

export interface ProcessRequestDto {
  session_id: string;
  organization_id: string;
  user_id: string;
  message: string;
  conversation_step: string;
  context?: ProcessContextDto;
  stream?: boolean;
  api_key?: string; // Optional API key for WebSocket authentication from query params
}

export interface IntentAnalysisRequestDto {
  message: string;
  context?: Record<string, any>;
  analysis_type?: string;
}

export interface RecommendationRequestDto {
  requirements: Record<string, any>;
  similar_workflows: Array<Record<string, any>>;
  user_context: Record<string, any>;
  organization_id: string;
}

export interface SynthesisRequestDto {
  conversation_context: Record<string, any>;
  analytics_data: Record<string, any>;
  workflow_data: Record<string, any>;
  user_intent: Record<string, any>;
  response_type: string;
}

export interface SessionClearRequestDto {
  session_id: string;
}

export interface SessionInfoRequestDto {
  session_id: string;
}

// Response DTOs

export interface ProcessResponseDto {
  message: string;
  action: string;
  workflowRevision?: WorkflowRevisionInfoDto; // Workflow revision information (replaces deprecated workflow_spec)
  recommendations?: Array<Record<string, any>>;
  analytics_insights?: Record<string, any>;
  conversation_context: {
    step: string;
    intent?: string;
    confidence: number;
    topic?: string;
    enriched?: boolean;
  };
  ready_to_deploy?: boolean;
  revisionContext?: {
    isRefinement: boolean; // True if this refined an existing workflow
    baseWorkflowId?: string; // ID of workflow that was refined
    baseVersion?: number; // Version that was refined
    changeType: 'create' | 'refine' | 'regenerate' | 'validate';
  };
}

export interface ProcessStreamChunkDto {
  // Standard streaming fields
  type?: string;
  content?: string | null;
  delta?: string;
  finished?: boolean;
  done?: boolean;
  currentVersion?: number;
  newVersion?: number;
  timestamp?: number;
  preserveElements?: string[];

  workflowId?: string;
  // Action and workflow data
  action?: string;
  workflowRevision?: WorkflowRevisionInfoDto; // Workflow revision information (replaces deprecated workflowSpec)
  recommendations?: Array<Record<string, any>>;
  analyticsInsights?: Record<string, any>;
  conversationContext?: {
    step: string;
    intent?: string;
    confidence: number;
  };
  readyToDeploy?: boolean;
  finishReason?: string;

  // Metadata for enrichment
  metadata?: Record<string, any>;
  processingTime?: number;
  workflowChunk?: {
    type: 'workflow_chunk';
    phase: 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
    component: string;
    data: any;
    partialSpec: any;
    progress: number;
    isValid: boolean;
    timestamp: number;
    revisionInfo?: {
      version: number;
      parentVersion?: number;
      changes: string[];
      isIncremental: boolean;
      baseWorkflowId?: string;
    };
  };
  // Enhanced workflow revision context for streaming
  revisionContext?: {
    isRefinement: boolean; // True if this is a workflow refinement vs new generation
    baseWorkflowId?: string; // ID of workflow being refined
    baseVersion?: number; // Version being refined
    targetVersion?: number; // Expected new version
    changeType: 'create' | 'refine' | 'regenerate' | 'validate';
    preservedElements?: string[]; // Elements that should be preserved during refinement
    modifiedElements?: string[]; // Elements that are being modified
  };
  error?: string;
}

export interface ProcessStreamResponseDto {
  stream: AsyncIterableIterator<ProcessStreamChunkDto>;
  sessionId: string;
  requestId: string;
  metadata: {
    startTime: number;
    userId: string;
    organizationId: string;
  };
}

export interface IntentAnalysisResponseDto {
  primary_intent: string;
  confidence: number;
  secondary_intents: string[];
  entities: Record<string, any>;
  workflow_related: boolean;
  analytics_related: boolean;
  requires_context: boolean;
}

export interface RecommendationResponseDto {
  recommendations: Array<Record<string, any>>;
  workflowRevision?: WorkflowRevisionInfoDto; // Workflow revision information (replaces deprecated workflow_specification)
  confidence: number;
  reasoning: string;
  alternatives: Array<Record<string, any>>;
  complexity: string;
  generated_at: string;
}

export interface SynthesisResponseDto {
  message: string;
  next_question?: string;
  conversation_state: string;
  progress: Record<string, any>;
  analytics_summary?: string;
  visualizations: string[];
  insights: string[];
  workflowRevision?: WorkflowRevisionInfoDto; // Workflow revision information (replaces deprecated workflow_spec)
  validation?: Record<string, any>;
  next_steps: string[];
  action_items: Array<Record<string, any>>;
  confidence: number;
  reasoning: string;
  generated_at: string;
}

export interface SessionInfoResponseDto {
  session_id: string;
  created_at: string;
  last_activity: string;
  context: Record<string, any>;
  message_count: number;
  status: string;
}

export interface HealthResponseDto {
  healthy: boolean;
  status: "healthy" | "degraded" | "unhealthy";
  checks: {
    service: boolean;
    dependencies: {
      redis?: boolean;
      llm_backend?: boolean;
    };
  };
  uptime: number;
  version: string;
  timestamp: string;
}

export interface MetricsResponseDto {
  totalRequests: number;
  averageProcessingTime: number;
  successRate: number;
  activeSessions: number;
  requestCounts: {
    process: number;
    analysis: number;
    recommendations: number;
    synthesis: number;
  };
  errorCounts: {
    total: number;
    byType: Record<string, number>;
  };
  sessionMetrics: {
    activeCount: number;
    averageDuration: number;
    totalCreated: number;
  };
  timestamp: string;
}

export interface CapabilitiesResponseDto {
  features: string[];
  models: string[];
  limitations: Record<string, any>;
  version: string;
}

// Error DTOs

export interface ErrorResponseDto {
  error: string;
  message: string;
  code: string;
  details?: Record<string, any>;
  timestamp: string;
}

// Session Management DTOs

export interface SessionState {
  session_id: string;
  organization_id: string;
  user_id: string;
  created_at: string;
  last_activity: string;
  context: Record<string, any>;
  message_count: number;
  status: "active" | "idle" | "expired";
}
