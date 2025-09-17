/**
 * Enhanced State Management with LangGraph Annotations
 * 
 * Provides comprehensive state management for the intelligence service
 * using LangGraph's Annotation.Root pattern for type-safe state composition
 */

import { Annotation } from "@langchain/langgraph";
import { BaseMessage } from "@langchain/core/messages";
import type { ProcessRequestDto } from "../../dto";

/**
 * Session metadata for tracking user and tenant context
 */
export interface SessionMetadata {
  sessionId: string;
  userId: string;
  tenantId: string;
  startTime: string;
  lastActivityTime: string;
  sessionType: "conversation" | "workflow_creation" | "workflow_refinement" | "deployment";
  environment?: "development" | "staging" | "production";
  apiVersion?: string;
}

/**
 * Understanding context from intent analysis
 */
export interface UnderstandingContext {
  intent: string | null;
  confidence: number;
  entities: Record<string, any>;
  requirements: Record<string, any>;
  ambiguities: string[];
  clarificationNeeded: boolean;
  contextualHistory: Array<{
    timestamp: string;
    intent: string;
    confidence: number;
  }>;
}

/**
 * Workflow management state
 */
export interface WorkflowManagement {
  currentSpec?: Record<string, any>;
  drafts: Array<{
    id?: string;
    version: number;
    generatedAt: string;
    triggerMessage: string;
    specification: Record<string, any>;
    changes: string[];
    refinementNotes?: string;
    validationResults?: {
      isValid: boolean;
      errors: string[];
      warnings: string[];
    };
  }>;
  currentDraftId?: string;
  currentVersion: number;
  deploymentReady: boolean;
  validationStatus?: {
    isValid: boolean;
    errors: string[];
    warnings: string[];
    lastValidated: string;
  };
  deploymentConfig?: {
    targetEnvironment: string;
    approvals: string[];
    scheduledAt?: string;
  };
}

/**
 * Agent coordination state for tracking multi-agent workflow
 */
export interface AgentCoordination {
  activeAgents: Set<string>;
  completedAgents: Set<string>;
  agentProgress: Record<string, {
    status: "pending" | "active" | "completed" | "failed";
    startTime?: string;
    endTime?: string;
    progress: number;
    output?: any;
    error?: string;
  }>;
  currentPhase: "initialization" | "understanding" | "generation" | "refinement" | "validation" | "deployment" | "completed";
  delegationHistory: Array<{
    timestamp: string;
    fromAgent: string;
    toAgent: string;
    reason: string;
    input: any;
  }>;
  parallelExecutions: Array<{
    agents: string[];
    startTime: string;
    completed: boolean;
  }>;
}

/**
 * RAG (Retrieval-Augmented Generation) context
 */
export interface RAGContext {
  retrievedDocuments: Array<{
    id: string;
    content: string;
    metadata: Record<string, any>;
    relevanceScore: number;
  }>;
  knowledgeBaseQueries: string[];
  patterns: Array<{
    patternId: string;
    name: string;
    description: string;
    applicability: number;
  }>;
  lastQueryTime?: string;
  cacheHits: number;
  cacheMisses: number;
}

/**
 * Streaming state for multi-level streaming support
 */
export interface StreamingState {
  enabled: boolean;
  level: "token" | "chunk" | "state";
  buffer: Array<{
    level: string;
    content: any;
    timestamp: string;
  }>;
  backpressure: boolean;
  priority: number;
  completedChunks: number;
  totalChunks?: number;
  streamStartTime?: string;
  lastChunkTime?: string;
}

/**
 * Error tracking and recovery state
 */
export interface ErrorRecovery {
  errors: Array<{
    timestamp: string;
    agent: string;
    error: string;
    stack?: string;
    recovered: boolean;
  }>;
  retryAttempts: Record<string, number>;
  circuitBreaker: {
    state: "closed" | "open" | "half-open";
    failures: number;
    lastFailureTime?: string;
    nextRetryTime?: string;
  };
  fallbackActivated: boolean;
}

/**
 * Performance metrics for monitoring
 */
export interface PerformanceMetrics {
  latencies: Record<string, number[]>;
  throughput: {
    messagesPerSecond: number;
    tokensPerSecond: number;
  };
  resourceUsage: {
    memoryMB: number;
    cpuPercent: number;
  };
  cacheStats: {
    hits: number;
    misses: number;
    evictions: number;
  };
}

/**
 * Enhanced state definition using LangGraph Annotation.Root
 * This provides type-safe state composition with automatic merging
 */
export const EnhancedStateAnnotation = Annotation.Root({
  // Core conversation state
  messages: Annotation<BaseMessage[]>({
    reducer: (curr, next) => [...curr, ...next],
    default: () => [],
  }),
  
  // Session information
  sessionMetadata: Annotation<SessionMetadata>({
    reducer: (curr, next) => ({ ...curr, ...next }),
  }),
  
  // Understanding and intent
  understanding: Annotation<UnderstandingContext>({
    reducer: (curr, next) => ({
      ...curr,
      ...next,
      contextualHistory: [
        ...(curr?.contextualHistory || []),
        ...(next?.contextualHistory || []),
      ],
    }),
    default: () => ({
      intent: null,
      confidence: 0,
      entities: {},
      requirements: {},
      ambiguities: [],
      clarificationNeeded: false,
      contextualHistory: [],
    }),
  }),
  
  // Workflow management
  workflow: Annotation<WorkflowManagement>({
    reducer: (curr, next) => ({
      ...curr,
      ...next,
      drafts: next?.drafts || curr?.drafts || [],
    }),
    default: () => ({
      drafts: [],
      currentVersion: 0,
      deploymentReady: false,
    }),
  }),
  
  // Agent coordination
  coordination: Annotation<AgentCoordination>({
    reducer: (curr, next) => {
      const merged = { ...curr, ...next };
      // Ensure Sets are properly merged
      if (next?.activeAgents) {
        merged.activeAgents = new Set([
          ...(curr?.activeAgents || []),
          ...next.activeAgents,
        ]);
      }
      if (next?.completedAgents) {
        merged.completedAgents = new Set([
          ...(curr?.completedAgents || []),
          ...next.completedAgents,
        ]);
      }
      return merged;
    },
    default: () => ({
      activeAgents: new Set(),
      completedAgents: new Set(),
      agentProgress: {},
      currentPhase: "initialization",
      delegationHistory: [],
      parallelExecutions: [],
    }),
  }),
  
  // RAG context
  rag: Annotation<RAGContext>({
    reducer: (curr, next) => ({
      ...curr,
      ...next,
      retrievedDocuments: [
        ...(curr?.retrievedDocuments || []),
        ...(next?.retrievedDocuments || []),
      ],
      knowledgeBaseQueries: [
        ...(curr?.knowledgeBaseQueries || []),
        ...(next?.knowledgeBaseQueries || []),
      ],
    }),
    default: () => ({
      retrievedDocuments: [],
      knowledgeBaseQueries: [],
      patterns: [],
      cacheHits: 0,
      cacheMisses: 0,
    }),
  }),
  
  // Streaming configuration
  streaming: Annotation<StreamingState>({
    reducer: (curr, next) => ({
      ...curr,
      ...next,
      buffer: [...(curr?.buffer || []), ...(next?.buffer || [])],
    }),
    default: () => ({
      enabled: false,
      level: "chunk",
      buffer: [],
      backpressure: false,
      priority: 0,
      completedChunks: 0,
    }),
  }),
  
  // Error recovery
  errorRecovery: Annotation<ErrorRecovery>({
    reducer: (curr, next) => ({
      ...curr,
      ...next,
      errors: [...(curr?.errors || []), ...(next?.errors || [])],
    }),
    default: () => ({
      errors: [],
      retryAttempts: {},
      circuitBreaker: {
        state: "closed",
        failures: 0,
      },
      fallbackActivated: false,
    }),
  }),
  
  // Performance metrics
  metrics: Annotation<PerformanceMetrics>({
    reducer: (curr, next) => {
      const merged = { ...curr, ...next };
      // Merge latency arrays
      if (next?.latencies) {
        merged.latencies = { ...curr?.latencies };
        Object.entries(next.latencies).forEach(([key, values]) => {
          merged.latencies[key] = [
            ...(merged.latencies[key] || []),
            ...values,
          ];
        });
      }
      return merged;
    },
    default: () => ({
      latencies: {},
      throughput: {
        messagesPerSecond: 0,
        tokensPerSecond: 0,
      },
      resourceUsage: {
        memoryMB: 0,
        cpuPercent: 0,
      },
      cacheStats: {
        hits: 0,
        misses: 0,
        evictions: 0,
      },
    }),
  }),
  
  // Final response tracking
  finalResponse: Annotation<string | null>({
    reducer: (curr, next) => next || curr,
    default: () => null,
  }),
  
  // Deployment action
  action: Annotation<string | null>({
    reducer: (curr, next) => next || curr,
    default: () => null,
  }),
});

/**
 * Type alias for the enhanced state
 */
export type EnhancedState = typeof EnhancedStateAnnotation.State;

/**
 * Initialize enhanced state from a process request
 */
export function createEnhancedState(
  sessionId: string,
  userId: string,
  tenantId: string,
  request?: ProcessRequestDto
): EnhancedState {
  const now = new Date().toISOString();
  
  // Determine session type based on context
  let sessionType: SessionMetadata["sessionType"] = "conversation";
  if (request?.context?.currentWorkflow) {
    sessionType = request.context.refinementContext ? "workflow_refinement" : "workflow_creation";
  }
  
  // Extract workflow context if available
  const currentWorkflow = request?.context?.currentWorkflow;
  const workflowState: Partial<WorkflowManagement> = currentWorkflow ? {
    currentSpec: currentWorkflow.specification,
    drafts: [{
      version: currentWorkflow.versionInfo.currentVersion,
      generatedAt: currentWorkflow.versionInfo.lastModifiedAt,
      triggerMessage: request?.context?.refinementContext?.changeDescription || "Base workflow",
      specification: currentWorkflow.specification,
      changes: [],
      refinementNotes: "Existing workflow loaded for refinement",
    }],
    currentVersion: currentWorkflow.versionInfo.currentVersion,
    deploymentReady: false,
  } : undefined;
  
  return {
    messages: [],
    sessionMetadata: {
      sessionId,
      userId,
      tenantId,
      startTime: now,
      lastActivityTime: now,
      sessionType,
      environment: request?.context?.environment as any || "development",
      apiVersion: "1.0.0",
    },
    understanding: {
      intent: null,
      confidence: 0,
      entities: request?.context || {},
      requirements: {},
      ambiguities: [],
      clarificationNeeded: false,
      contextualHistory: [],
    },
    workflow: workflowState || {
      drafts: [],
      currentVersion: 0,
      deploymentReady: false,
    },
    coordination: {
      activeAgents: new Set(),
      completedAgents: new Set(),
      agentProgress: {},
      currentPhase: currentWorkflow ? "refinement" : "initialization",
      delegationHistory: [],
      parallelExecutions: [],
    },
    rag: {
      retrievedDocuments: [],
      knowledgeBaseQueries: [],
      patterns: [],
      cacheHits: 0,
      cacheMisses: 0,
    },
    streaming: {
      enabled: request?.streamingEnabled !== false,
      level: "chunk",
      buffer: [],
      backpressure: false,
      priority: 0,
      completedChunks: 0,
    },
    errorRecovery: {
      errors: [],
      retryAttempts: {},
      circuitBreaker: {
        state: "closed",
        failures: 0,
      },
      fallbackActivated: false,
    },
    metrics: {
      latencies: {},
      throughput: {
        messagesPerSecond: 0,
        tokensPerSecond: 0,
      },
      resourceUsage: {
        memoryMB: process.memoryUsage().heapUsed / 1024 / 1024,
        cpuPercent: 0,
      },
      cacheStats: {
        hits: 0,
        misses: 0,
        evictions: 0,
      },
    },
    finalResponse: null,
    action: null,
  };
}

/**
 * State persistence utilities
 */
export class StatePersistence {
  /**
   * Serialize state for persistence
   */
  static serialize(state: EnhancedState): string {
    // Convert Sets to Arrays for JSON serialization
    const serializable = {
      ...state,
      coordination: {
        ...state.coordination,
        activeAgents: Array.from(state.coordination.activeAgents),
        completedAgents: Array.from(state.coordination.completedAgents),
      },
    };
    return JSON.stringify(serializable);
  }
  
  /**
   * Deserialize state from persistence
   */
  static deserialize(data: string): EnhancedState {
    const parsed = JSON.parse(data);
    // Convert Arrays back to Sets
    return {
      ...parsed,
      coordination: {
        ...parsed.coordination,
        activeAgents: new Set(parsed.coordination.activeAgents),
        completedAgents: new Set(parsed.coordination.completedAgents),
      },
    };
  }
  
  /**
   * Merge two states with conflict resolution
   */
  static merge(current: EnhancedState, incoming: Partial<EnhancedState>): EnhancedState {
    const merged = { ...current };
    
    // Use annotation reducers for proper merging
    Object.entries(incoming).forEach(([key, value]) => {
      if (value !== undefined) {
        const annotation = (EnhancedStateAnnotation as any).spec[key];
        if (annotation?.reducer) {
          (merged as any)[key] = annotation.reducer((current as any)[key], value);
        } else {
          (merged as any)[key] = value;
        }
      }
    });
    
    return merged;
  }
}