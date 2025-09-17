/**
 * LangGraph Conversation Workflow
 * Main workflow orchestrator that replaces XState state machine
 */

import { StateGraph, END, START, CompiledStateGraph, Annotation } from "@langchain/langgraph";
import { MemorySaver } from "@langchain/langgraph";
import { HumanMessage, AIMessage, BaseMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import log from "encore.dev/log";
import { hybridCheckpointer } from "./hybrid-checkpointer";

import {
  ConversationState,
  createInitialState,
  analyzeIntentNode,
  generateResponseNode,
  generateStreamingResponseNode,
  gatherRequirementsNode,
  generateWorkflowNode,
  errorHandlingNode,
} from "./conversation-graph";
import { processStreamingRequest as processEnhancedStreamingRequest } from "./conversation-workflow-streaming";
import type { ProcessRequestDto } from "../dto";

/**
 * LangGraph State Annotation for ConversationState
 * Defines the state schema for the workflow graph
 */
const ConversationStateAnnotation = Annotation.Root({
  // Core state information
  sessionId: Annotation<string>,
  userId: Annotation<string>,
  tenantId: Annotation<string>,
  
  // Conversation flow - messages should use a reducer to concatenate
  messages: Annotation<BaseMessage[]>({
    reducer: (left: BaseMessage[], right: BaseMessage | BaseMessage[]) => {
      if (Array.isArray(right)) {
        return left.concat(right);
      }
      return left.concat([right]);
    },
    default: () => [],
  }),
  
  currentStep: Annotation<string>,
  intent: Annotation<string | undefined>,
  confidence: Annotation<number>,
  
  // Context and entities
  entities: Annotation<Record<string, any>>,
  requirements: Annotation<Record<string, any>>,
  workflowSpec: Annotation<Record<string, any> | undefined>,
  workflowDrafts: Annotation<Array<{
    version: number;
    generatedAt: string;
    triggerMessage: string;
    specification: Record<string, any>;
    changes?: string[];
    refinementNotes?: string;
  }> | undefined>,
  currentWorkflowVersion: Annotation<number | undefined>,
  recommendations: Annotation<Array<Record<string, any>> | undefined>,
  
  // Metadata
  progress: Annotation<{
    completionPercentage: number;
    currentPhase: string;
    remainingTasks: number;
  }>,
  metadata: Annotation<Record<string, any>>,
  
  // Error handling
  errorCount: Annotation<number>,
  retryCount: Annotation<number>,
  
  // Final response
  finalResponse: Annotation<string | undefined>,
  action: Annotation<string | undefined>,
  readyToDeploy: Annotation<boolean>,
  
  // Streaming state
  streaming: Annotation<boolean>,
  streamComplete: Annotation<boolean>,
});

/**
 * Conversation Workflow Graph
 * Defines the flow between different conversation states
 */
export class ConversationWorkflow {
  private graph: StateGraph<typeof ConversationStateAnnotation.State>;
  private checkpointer: typeof hybridCheckpointer;
  private compiled: CompiledStateGraph<typeof ConversationStateAnnotation.State, Partial<typeof ConversationStateAnnotation.State>>;

  constructor() {
    // Use hybrid checkpointer for Redis + PostgreSQL persistence
    this.checkpointer = hybridCheckpointer;
    this.graph = this.buildGraph();
    this.compiled = this.graph.compile({ checkpointer: this.checkpointer });
    
    log.info("ConversationWorkflow initialized with persistent checkpointer", {
      stats: this.checkpointer.getStats()
    });
  }

  private buildGraph(): StateGraph<typeof ConversationStateAnnotation.State> {
    // Create StateGraph with Annotation-based state definition for v0.2.x
    const workflow = new StateGraph(ConversationStateAnnotation);

    // Add nodes
    workflow.addNode("analyze_intent", analyzeIntentNode);
    workflow.addNode("generate_response", generateResponseNode);
    workflow.addNode("gather_requirements", gatherRequirementsNode);
    workflow.addNode("generate_workflow", generateWorkflowNode);
    workflow.addNode("error_handling", errorHandlingNode);

    // Define the workflow entry point using START
    workflow.addEdge(START, "analyze_intent");

    // Add conditional edges based on intent and state
    workflow.addConditionalEdges(
      "analyze_intent",
      this.routeAfterIntentAnalysis,
      {
        "gather_requirements": "gather_requirements",
        "generate_response": "generate_response",
        "error": "error_handling",
      }
    );

    workflow.addConditionalEdges(
      "gather_requirements",
      this.routeAfterRequirements,
      {
        "generate_workflow": "generate_workflow",
        "continue_gathering": "gather_requirements",
        "generate_response": "generate_response",
        "error": "error_handling",
      }
    );

    workflow.addConditionalEdges(
      "generate_workflow",
      this.routeAfterWorkflowGeneration,
      {
        "complete": END,
        "error": "error_handling",
      }
    );

    // Simple edges
    workflow.addEdge("generate_response", END);
    workflow.addEdge("error_handling", END);

    return workflow;
  }

  /**
   * Route after intent analysis
   */
  private routeAfterIntentAnalysis(state: ConversationState): string {
    log.debug("🔀 Routing after intent analysis", {
      sessionId: state.sessionId,
      intent: state.intent,
      confidence: state.confidence,
      errorCount: state.errorCount
    });

    if (state.errorCount > 0) {
      return "error";
    }

    // Route to workflow creation for workflow-related intents with high confidence
    if (state.intent?.includes("workflow") && state.confidence > 0.6) {
      return "gather_requirements";
    }

    // Default to general response generation
    return "generate_response";
  }

  /**
   * Route after requirements gathering
   */
  private routeAfterRequirements(state: ConversationState): string {
    log.debug("🔀 Routing after requirements gathering", {
      sessionId: state.sessionId,
      requirementCount: Object.keys(state.requirements).length,
      currentStep: state.currentStep,
      errorCount: state.errorCount
    });

    if (state.errorCount > 0) {
      return "error";
    }

    if (state.currentStep === "generating_workflow") {
      return "generate_workflow";
    }

    // Prevent infinite requirements gathering - move to response generation after multiple attempts
    // Check multiple ways to exit the loop
    const messageCount = state.messages.length;
    const requirementCount = Object.keys(state.requirements).length;
    
    // Force exit after any reasonable attempt
    if (messageCount >= 2 || requirementCount >= 3) {
      log.info("🔄 Requirements gathering timeout - moving to response generation", {
        sessionId: state.sessionId,
        messageCount,
        requirementCount
      });
      return "generate_response";
    }

    return "continue_gathering";
  }

  /**
   * Route after workflow generation
   */
  private routeAfterWorkflowGeneration(state: ConversationState): string {
    log.debug("🔀 Routing after workflow generation", {
      sessionId: state.sessionId,
      hasWorkflowSpec: !!state.workflowSpec,
      errorCount: state.errorCount
    });

    if (state.errorCount > 0) {
      return "error";
    }

    return "complete";
  }

  /**
   * Process a single conversation request
   */
  async processRequest(
    sessionId: string,
    userId: string,
    tenantId: string,
    request: ProcessRequestDto
  ): Promise<{
    response: string;
    action: string;
    conversationContext: {
      step: string;
      intent: string;
      confidence: number;
    };
    readyToDeploy: boolean;
    workflowSpec?: any;
    recommendations?: any[];
  }> {
    try {
      log.info("🚀 Processing conversation request", {
        sessionId,
        userId,
        tenantId,
        messageLength: request.message.length
      });

      // Create thread configuration with recursion limit
      const config: RunnableConfig = {
        configurable: { 
          thread_id: sessionId,
          user_id: userId,
          tenant_id: tenantId,
        },
        recursionLimit: 10, // Prevent infinite loops
      };

      // Get current state or create initial state
      const checkpoints = await this.compiled.getStateHistory(config);
      const currentState = checkpoints.length > 0 ? 
        checkpoints[0].values : 
        createInitialState(sessionId, userId, tenantId, request);

      // Add user message to state
      const updatedState: ConversationState = {
        ...currentState,
        messages: [
          ...currentState.messages,
          new HumanMessage(request.message),
        ],
        streaming: false,
      };

      // Invoke the workflow with recursion limit
      const invokeConfig = {
        ...config,
        recursionLimit: 10, // Apply same recursion limit to invoke
      };
      const result = await this.compiled.invoke(updatedState, invokeConfig);

      log.info("✅ Conversation request processed", {
        sessionId,
        intent: result.intent,
        action: result.action,
        step: result.currentStep
      });

      // Return response in expected format
      return {
        response: result.finalResponse || "I'm processing your request...",
        action: result.action || "continue_conversation",
        conversationContext: {
          step: result.currentStep || "analyzing_intent",
          intent: result.intent || "unknown",
          confidence: result.confidence || 0.5,
        },
        readyToDeploy: result.readyToDeploy || false,
        workflowSpec: result.workflowSpec,
        recommendations: result.recommendations,
      };
    } catch (error) {
      log.error("❌ Conversation request processing failed", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });

      return {
        response: "I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question?",
        action: "error",
        conversationContext: {
          step: "error",
          intent: "unknown",
          confidence: 0.1,
        },
        readyToDeploy: false,
      };
    }
  }

  /**
   * Process a streaming conversation request
   */
  async *processStreamingRequest(
    sessionId: string,
    userId: string,
    tenantId: string,
    request: ProcessRequestDto
  ): AsyncIterableIterator<{
    delta: string;
    content: string;
    finished: boolean;
    processingTime: number;
    action?: string;
    conversationContext?: {
      step: string;
      intent: string;
      confidence: number;
    };
    readyToDeploy?: boolean;
    workflowSpec?: any;
    recommendations?: any[];
    finishReason?: string;
  }> {
    const startTime = Date.now();

    try {
      log.info("🚀 Processing streaming conversation request", {
        sessionId,
        userId,
        tenantId,
        messageLength: request.message.length,
        conversationStep: request.conversation_step,
      });

      // Get current state or create initial state
      let currentState: ConversationState;
      let isRefinementMode = false;
      
      try {
        const checkpoint = await this.checkpointer.getTuple({
          configurable: { 
            thread_id: sessionId,
          },
        });
        
        if (checkpoint && checkpoint[0]?.channel_values) {
          currentState = checkpoint[0].channel_values as ConversationState;
          
          // Check if this is a refinement request
          // Import detectRefinementIntent function from conversation-graph
          const { detectRefinementIntent } = await import('./conversation-graph');
          isRefinementMode = request.conversation_step === 'refinement' || 
                           detectRefinementIntent(request.message, currentState);
          
          log.info("📚 Retrieved existing conversation state", {
            sessionId,
            workflowDraftsCount: currentState.workflowDrafts?.length || 0,
            messageCount: currentState.messages?.length || 0,
            isRefinementMode,
            conversationStep: request.conversation_step
          });
        } else {
          currentState = createInitialState(sessionId, userId, tenantId, request);
          log.info("🆕 Created new conversation state", { sessionId });
        }
      } catch (error) {
        log.error("Failed to retrieve state, creating new", { sessionId, error });
        currentState = createInitialState(sessionId, userId, tenantId, request);
      }

      // Configure the request
      const config = { 
        configurable: { 
          thread_id: sessionId,
          user_id: userId,
          tenant_id: tenantId,
        },
        recursionLimit: 5 
      };

      // Use enhanced streaming from conversation-workflow-streaming.ts
      const enhancedIterator = processEnhancedStreamingRequest(
        sessionId,
        userId,
        tenantId,
        request,
        currentState,
        config
      );

      let finalState: ConversationState | null = null;
      let hasStreamedContent = false;

      // Stream chunks from enhanced streaming
      for await (const chunk of enhancedIterator) {
        hasStreamedContent = true;
        
        // Update final state if provided
        if (chunk.state) {
          finalState = chunk.state;
        }

        // Debug log for final chunks
        if (chunk.finished) {
          log.info("🔍 Sending final streaming chunk to WebSocket client", {
            sessionId,
            hasWorkflowSpec: !!chunk.workflowSpec,
            workflowSpecName: chunk.workflowSpec?.name,
            workflowSpecStates: chunk.workflowSpec?.states?.length,
            action: chunk.action,
            contentLength: chunk.content.length
          });
        }

        // Yield chunk in the expected WebSocket format
        yield chunk;

        // Break after final chunk
        if (chunk.finished) {
          break;
        }
      }
      
      // Save final state to checkpointer after streaming completes
      if (finalState && hasStreamedContent) {
        try {
          const checkpoint = {
            id: `checkpoint_${Date.now()}`,
            channel_values: finalState,
            channel_versions: {},
            versions_seen: {},
          };
          
          const metadata = {
            source: "streaming",
            thread_id: sessionId,
            timestamp: new Date().toISOString(),
            workflowDrafts: finalState.workflowDrafts?.length || 0,
          };
          
          await this.checkpointer.put(
            { configurable: { thread_id: sessionId } },
            checkpoint,
            metadata
          );
          
          log.info("💾 Saved conversation state to checkpointer", {
            sessionId,
            workflowDraftsCount: finalState.workflowDrafts?.length || 0,
            messageCount: finalState.messages?.length || 0
          });
        } catch (saveError) {
          log.error("Failed to save state to checkpointer", {
            sessionId,
            error: saveError instanceof Error ? saveError.message : String(saveError)
          });
        }
      }
      
      log.info("✅ Enhanced streaming completed successfully", {
        sessionId,
        hasStreamedContent,
        finalLength: finalState?.finalResponse?.length || 0
      });

    } catch (error) {
      log.error("❌ Streaming conversation request failed", {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });

      yield {
        delta: '',
        content: "I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question?",
        finished: true,
        processingTime: Date.now() - startTime,
        action: "error",
        conversationContext: {
          step: "error",
          intent: "unknown",
          confidence: 0.1,
        },
        readyToDeploy: false,
        finishReason: "error",
      };
    }
  }

  /**
   * Get conversation state for a session
   */
  async getConversationState(sessionId: string, userId: string, tenantId: string): Promise<ConversationState | null> {
    try {
      const config: RunnableConfig = {
        configurable: { 
          thread_id: sessionId,
          user_id: userId,
          tenant_id: tenantId,
        },
      };

      const checkpoints = await this.compiled.getStateHistory(config);
      
      if (checkpoints.length > 0) {
        return checkpoints[0].values;
      }

      return null;
    } catch (error) {
      log.error("Failed to get conversation state", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Reset conversation state for a session
   */
  async resetConversationState(sessionId: string, userId: string, tenantId: string): Promise<void> {
    try {
      const config: RunnableConfig = {
        configurable: { 
          thread_id: sessionId,
          user_id: userId,
          tenant_id: tenantId,
        },
      };

      // Clear the checkpoint for this thread
      // Note: In a production system, you might want to keep the checkpoint but mark it as reset
      await this.checkpointer.put(config, 
        { configurable: { thread_id: sessionId }, metadata: {} },
        createInitialState(sessionId, userId, tenantId)
      );

      log.info("Conversation state reset", { sessionId });
    } catch (error) {
      log.error("Failed to reset conversation state", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Get workflow statistics
   */
  getStats(): {
    activeConversations: number;
    checkpointSize: number;
    sessions: string[];
  } {
    const stats = this.checkpointer.getStats();
    return {
      activeConversations: stats.totalSessions,
      checkpointSize: stats.totalSessions,
      sessions: stats.sessions,
    };
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    // Cleanup checkpointer if needed
    log.info("Conversation workflow cleanup completed");
  }
}

// Singleton instance
let conversationWorkflowInstance: ConversationWorkflow | null = null;

export function getConversationWorkflow(): ConversationWorkflow {
  if (!conversationWorkflowInstance) {
    conversationWorkflowInstance = new ConversationWorkflow();
  }
  return conversationWorkflowInstance;
}