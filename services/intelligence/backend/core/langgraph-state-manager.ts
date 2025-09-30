/**
 * LangGraph State Manager
 * Replaces XState StateMachineManager with LangGraph-native state management
 */

import { getConversationWorkflow, ConversationWorkflow } from "./conversation-workflow";
import { ConversationState } from "./conversation-graph";
import type { ProcessRequestDto } from "../dto";
import log from "encore.dev/log";

export interface LangGraphSession {
  sessionId: string;
  userId: string;
  organizationId: string;
  workflow: ConversationWorkflow;
  lastActivity: Date;
  messageCount: number;
  metadata: Record<string, any>;
}

export interface ConversationContext {
  sessionId: string;
  userId: string;
  organizationId: string;
  intent?: string;
  confidence: number;
  entities: Record<string, any>;
  workflowSpec?: Record<string, any>;
  requirements: Record<string, any>;
  recommendations?: Array<Record<string, any>>;
  conversationHistory: Array<{ role: string; content: string; timestamp: string }>;
  errorCount: number;
  retryCount: number;
  currentStep: string;
  progress: {
    completionPercentage: number;
    currentPhase: string;
    remainingTasks: number;
  };
  metadata: Record<string, any>;
}

/**
 * LangGraph State Manager
 * Manages conversation sessions using LangGraph workflows instead of XState
 */
export class LangGraphStateManager {
  private sessions = new Map<string, LangGraphSession>();
  private workflow: ConversationWorkflow;

  constructor() {
    this.workflow = getConversationWorkflow();

    // Setup cleanup interval
    setInterval(() => this.cleanup(), 30 * 60 * 1000); // 30 minutes

    log.info("LangGraph State Manager initialized");
  }

  /**
   * Get or create a conversation session
   */
  getOrCreateSession(
    sessionId: string,
    userId: string,
    organizationId: string
  ): LangGraphSession {
    let session = this.sessions.get(sessionId);

    if (!session) {
      session = {
        sessionId,
        userId,
        organizationId,
        workflow: this.workflow,
        lastActivity: new Date(),
        messageCount: 0,
        metadata: {},
      };

      this.sessions.set(sessionId, session);

      log.info("Created new LangGraph session", {
        sessionId,
        userId,
        organizationId
      });
    } else {
      // Update activity
      session.lastActivity = new Date();
    }

    return session;
  }

  /**
   * Process a conversation request
   */
  async processRequest(
    sessionId: string,
    userId: string,
    organizationId: string,
    request: ProcessRequestDto
  ): Promise<{
    message: string;
    action: string;
    conversation_context: {
      step: string;
      intent: string;
      confidence: number;
    };
    ready_to_deploy: boolean;
    workflow_spec?: any;
    recommendations?: any[];
    analytics_insights?: any;
  }> {
    try {
      // Get or create session
      const session = this.getOrCreateSession(sessionId, userId, organizationId);
      session.messageCount++;

      log.info("Processing request with LangGraph", {
        sessionId,
        messageCount: session.messageCount,
        messageLength: request.message.length
      });

      // Process through LangGraph workflow
      const result = await this.workflow.processRequest(
        sessionId,
        userId,
        organizationId,
        request
      );

      // Update session activity
      session.lastActivity = new Date();

      log.info("LangGraph request processed successfully", {
        sessionId,
        intent: result.conversationContext.intent,
        action: result.action,
        step: result.conversationContext.step
      });

      // Return in expected format
      return {
        message: result.response,
        action: result.action,
        conversation_context: result.conversationContext,
        ready_to_deploy: result.readyToDeploy,
        workflow_spec: result.workflowSpec,
        recommendations: result.recommendations,
        analytics_insights: {}, // Can be populated based on conversation analysis
      };
    } catch (error) {
      log.error("LangGraph request processing failed", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });

      return {
        message: "I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question?",
        action: "error",
        conversation_context: {
          step: "error",
          intent: "unknown",
          confidence: 0.1,
        },
        ready_to_deploy: false,
      };
    }
  }

  /**
   * Process a streaming conversation request
   */
  async processStreamingRequest(
    sessionId: string,
    userId: string,
    organizationId: string,
    request: ProcessRequestDto
  ): Promise<{
    stream: AsyncIterableIterator<{
      delta: string;
      content: string;
      finished: boolean;
      processingTime: number;
      action?: string;
      conversation_context?: {
        step: string;
        intent: string;
        confidence: number;
      };
      ready_to_deploy?: boolean;
      workflow_spec?: any;
      recommendations?: any[];
      analytics_insights?: any;
      finishReason?: string;
    }>;
    sessionId: string;
    requestId: string;
    metadata: {
      startTime: number;
      userId: string;
      organizationId: string;
    };
  }> {
    const startTime = Date.now();
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    try {
      // Get or create session
      const session = this.getOrCreateSession(sessionId, userId, organizationId);
      session.messageCount++;

      // Log workflow context for debugging
      const hasCurrentWorkflow = !!request.context?.currentWorkflow;

      log.info("Processing streaming request with LangGraph", {
        sessionId,
        requestId,
        messageCount: session.messageCount,
        messageLength: request.message.length,
        conversationStep: request.conversation_step,
        hasCurrentWorkflow,
        currentWorkflowId: request.context?.currentWorkflow?.id,
        currentWorkflowStates: request.context?.currentWorkflow?.states?.length || 0
      });

      // Create streaming iterator
      const streamIterator = this.workflow.processStreamingRequest(
        sessionId,
        userId,
        organizationId,
        request
      );

      // Wrap the iterator to add analytics insights and update session
      const wrappedIterator = async function* (
        this: LangGraphStateManager,
        session: LangGraphSession
      ) {
        for await (const chunk of streamIterator) {
          // Update session activity on each chunk
          session.lastActivity = new Date();

          // Add analytics insights if this is the final chunk
          if (chunk.finished) {
            yield {
              ...chunk,
              analytics_insights: {
                processingTime: chunk.processingTime,
                sessionMessageCount: session.messageCount,
                conversationLength: chunk.content.length,
              },
            };
          } else {
            yield chunk;
          }
        }
      }.bind(this, session);

      return {
        stream: wrappedIterator(),
        sessionId,
        requestId,
        metadata: {
          startTime,
          userId,
          organizationId,
        },
      };
    } catch (error) {
      log.error("LangGraph streaming request failed", {
        sessionId,
        requestId,
        error: error instanceof Error ? error.message : String(error)
      });

      // Create error stream
      const errorStream = async function* () {
        yield {
          delta: '',
          content: "I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question?",
          finished: true,
          processingTime: Date.now() - startTime,
          action: "error",
          conversation_context: {
            step: "error",
            intent: "unknown",
            confidence: 0.1,
          },
          ready_to_deploy: false,
          finishReason: "error",
        };
      };

      return {
        stream: errorStream(),
        sessionId,
        requestId,
        metadata: {
          startTime,
          userId,
          organizationId,
        },
      };
    }
  }

  /**
   * Get conversation state for compatibility with existing code
   */
  async getConversationState(sessionId: string, userId: string, organizationId: string): Promise<ConversationContext | null> {
    try {
      const state = await this.workflow.getConversationState(sessionId, userId, organizationId);

      if (!state) {
        return null;
      }

      // Convert LangGraph state to expected ConversationContext format
      return {
        sessionId: state.sessionId,
        userId: state.userId,
        organizationId: state.organizationId,
        intent: state.intent,
        confidence: state.confidence,
        entities: state.entities,
        workflowSpec: state.workflowSpec,
        requirements: state.requirements,
        recommendations: state.recommendations,
        conversationHistory: state.messages.map((msg, index) => ({
          role: (typeof msg?._getType === 'function' ? msg._getType() : msg?.type || msg?.role || 'unknown') === 'human' ? 'user' : 'assistant',
          content: msg.content?.toString() || '',
          timestamp: new Date(Date.now() - (state.messages.length - index) * 1000).toISOString(),
        })),
        errorCount: state.errorCount,
        retryCount: state.retryCount,
        currentStep: state.currentStep,
        progress: state.progress,
        metadata: state.metadata,
      };
    } catch (error) {
      log.error("Failed to get conversation state", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Get session state information (for compatibility)
   */
  getState(sessionId: string): {
    value: string;
    context: ConversationContext | null;
    can: (event: string) => boolean;
  } {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return {
        value: 'ready_for_request', // Changed from 'idle' to ensure LLM streaming is enabled
        context: null,
        can: () => true, // Always allow events
      };
    }

    // For LangGraph, we always return a state that enables streaming
    // This ensures shouldUseLLMStreaming returns true
    return {
      value: 'ready_for_request', // Use a state that enables streaming
      context: null, // Will be populated by async getConversationState if needed
      can: () => true, // LangGraph can always process events
    };
  }

  /**
   * Send event to workflow (for compatibility with existing code)
   */
  async sendEvent(
    sessionId: string,
    userId: string,
    organizationId: string,
    event: {
      type: string;
      intent?: string;
      confidence?: number;
      entities?: Record<string, any>;
      data?: any;
    }
  ): Promise<string> {
    try {
      log.debug("LangGraph handling event", {
        sessionId,
        eventType: event.type,
        intent: event.intent
      });

      // For LangGraph, events are processed through the normal request flow
      // We don't need explicit event handling like XState

      // Return the current step or a default
      const state = await this.workflow.getConversationState(sessionId, userId, organizationId);
      return state?.currentStep || 'analyzing_intent';
    } catch (error) {
      log.error("Failed to send event to LangGraph", {
        sessionId,
        eventType: event.type,
        error: error instanceof Error ? error.message : String(error)
      });
      return 'error';
    }
  }

  /**
   * Check if session is in specific state (for compatibility)
   */
  isInState(sessionId: string, state: string | string[]): boolean {
    const session = this.sessions.get(sessionId);

    if (!session) {
      // Return true for states that should enable streaming
      const streamingStates = ['ready_for_request', 'analyzing_intent', 'generating_response'];
      if (Array.isArray(state)) {
        return state.some(s => streamingStates.includes(s));
      }
      return streamingStates.includes(state);
    }

    // For LangGraph, we use a more flexible state checking approach
    // Always return true for states that should enable streaming
    const streamingStates = ['ready_for_request', 'analyzing_intent', 'generating_response'];

    if (Array.isArray(state)) {
      return state.some(s => streamingStates.includes(s));
    }
    return streamingStates.includes(state);
  }

  /**
   * Get current conversation step
   */
  async getCurrentStep(sessionId: string, userId: string, organizationId: string): Promise<string> {
    try {
      const state = await this.workflow.getConversationState(sessionId, userId, organizationId);
      return state?.currentStep || 'analyzing_intent';
    } catch (error) {
      log.error("Failed to get current step", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
      return 'analyzing_intent';
    }
  }

  /**
   * Get conversation progress
   */
  async getProgress(sessionId: string, userId: string, organizationId: string): Promise<{
    completionPercentage: number;
    currentPhase: string;
    remainingTasks: number;
  }> {
    try {
      const state = await this.workflow.getConversationState(sessionId, userId, organizationId);
      return state?.progress || {
        completionPercentage: 0,
        currentPhase: 'initialization',
        remainingTasks: 0,
      };
    } catch (error) {
      log.error("Failed to get progress", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
      return {
        completionPercentage: 0,
        currentPhase: 'initialization',
        remainingTasks: 0,
      };
    }
  }

  /**
   * Reset conversation state
   */
  async resetConversation(sessionId: string, userId: string, organizationId: string): Promise<void> {
    try {
      await this.workflow.resetConversationState(sessionId, userId, organizationId);

      // Also reset session metadata
      const session = this.sessions.get(sessionId);
      if (session) {
        session.messageCount = 0;
        session.lastActivity = new Date();
        session.metadata = {};
      }

      log.info("Conversation reset", { sessionId });
    } catch (error) {
      log.error("Failed to reset conversation", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Remove session
   */
  removeSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (session) {
      this.sessions.delete(sessionId);
      log.info("Session removed", { sessionId });
      return true;
    }
    return false;
  }

  /**
   * Cleanup inactive sessions
   */
  cleanup(): number {
    const before = this.sessions.size;
    const cutoff = Date.now() - (30 * 60 * 1000); // 30 minutes

    for (const [sessionId, session] of this.sessions) {
      if (session.lastActivity.getTime() < cutoff) {
        this.sessions.delete(sessionId);
      }
    }

    const cleaned = before - this.sessions.size;
    if (cleaned > 0) {
      log.info('Cleaned up inactive LangGraph sessions', { count: cleaned });
    }

    return cleaned;
  }

  /**
   * Get active session count
   */
  getActiveCount(): number {
    return this.sessions.size;
  }

  /**
   * Get all sessions (for debugging)
   */
  getAllSessions(): Map<string, LangGraphSession> {
    return new Map(this.sessions);
  }

  /**
   * Get workflow statistics
   */
  getStats(): {
    activeSessions: number;
    workflowStats: any;
  } {
    return {
      activeSessions: this.sessions.size,
      workflowStats: this.workflow.getStats(),
    };
  }

  /**
   * Cleanup resources
   */
  dispose(): void {
    this.sessions.clear();
    this.workflow.cleanup();
    log.info("LangGraph State Manager disposed");
  }
}

// Singleton instance
let langGraphStateManagerInstance: LangGraphStateManager | null = null;

export function getLangGraphStateManager(): LangGraphStateManager {
  if (!langGraphStateManagerInstance) {
    langGraphStateManagerInstance = new LangGraphStateManager();
  }
  return langGraphStateManagerInstance;
}

// Export for compatibility with existing StateMachineManager usage
export { getLangGraphStateManager as StateMachineManager };
export type { LangGraphSession as ConversationStateMachine };
