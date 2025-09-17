/**
 * Clean implementation of streaming workflow function
 * This will replace the broken streaming method in conversation-workflow.ts
 */

import { HumanMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import log from "encore.dev/log";
import {
  ConversationState,
  analyzeIntentNode,
  generateStreamingResponseNode,
} from "./conversation-graph";
import { processEnhancedStreamingRequest } from "./enhanced-streaming-node";
import type { ProcessRequestDto } from "../dto";

/**
 * Use enhanced streaming by default for parallel workflow generation
 */
export async function* processStreamingRequest(
  sessionId: string,
  userId: string,
  tenantId: string,
  request: ProcessRequestDto,
  currentState: ConversationState,
  config: RunnableConfig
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
  state?: ConversationState;
  type?: string;
  workflowChunk?: any;
}> {
  // Use the enhanced streaming with workflow chunks
  yield* processStreamingRequestWithChunks(
    sessionId,
    userId,
    tenantId,
    request,
    currentState,
    config
  );
}

/**
 * Streaming with progressive workflow chunks using enhanced parallel streaming
 */
export async function* processStreamingRequestWithChunks(
  sessionId: string,
  userId: string,
  tenantId: string,
  request: ProcessRequestDto,
  currentState: ConversationState,
  config: RunnableConfig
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
  state?: ConversationState;
  type?: string;
  workflowChunk?: any;
}> {
  const startTime = Date.now();
  let hasStreamedContent = false;
  let finalState: ConversationState | null = null;

  try {
    log.info("🚀 Processing streaming with workflow chunks", {
      sessionId,
      userId,
      tenantId,
      messageLength: request.message.length,
      conversationStep: request.conversation_step,
    });

    // Ensure currentState is properly initialized
    if (!currentState || typeof currentState !== 'object') {
      throw new Error('Invalid conversation state provided');
    }

    // Check if this is a refinement request
    const { detectRefinementIntent } = await import('./conversation-graph');
    const isRefinementMode = request.conversation_step === 'refinement' || 
                           detectRefinementIntent(request.message, currentState);
    
    // Extract currentWorkflow from context if provided
    const currentWorkflow = request.context?.currentWorkflow;
    
    if (isRefinementMode) {
      log.info("🔄 Refinement mode detected", {
        sessionId,
        conversationStep: request.conversation_step,
        existingDrafts: currentState.workflowDrafts?.length || 0,
        hasCurrentWorkflow: !!currentWorkflow,
        currentWorkflowStates: currentWorkflow?.states ? Object.keys(currentWorkflow.states).length : 0
      });
    }

    // If currentWorkflow is provided, update the state with it
    if (currentWorkflow && isRefinementMode) {
      // Store the current workflow as the latest draft for refinement
      const newDraft = {
        version: (currentState.workflowDrafts?.length || 0) + 1,
        generatedAt: new Date().toISOString(),
        triggerMessage: request.message,
        specification: currentWorkflow,
        refinementNotes: "User-provided workflow for refinement"
      };
      
      currentState.workflowDrafts = [
        ...(currentState.workflowDrafts || []),
        newDraft
      ];
      currentState.workflowSpec = currentWorkflow;
      currentState.currentWorkflowVersion = newDraft.version;
      
      log.info("📝 Updated state with user-provided workflow", {
        sessionId,
        version: newDraft.version,
        workflowId: currentWorkflow.id,
        workflowName: currentWorkflow.name
      });
    }

    // Add user message to state with null/undefined safety
    const updatedState: ConversationState = {
      ...currentState,
      messages: [
        ...(Array.isArray(currentState.messages) ? currentState.messages : []),
        new HumanMessage(request.message),
      ],
      streaming: true,
      // Preserve workflow drafts for refinement
      workflowDrafts: currentState.workflowDrafts,
      currentWorkflowVersion: currentState.currentWorkflowVersion,
      // Pass conversation_step through metadata for refinement detection
      metadata: {
        ...currentState.metadata,
        conversationStep: request.conversation_step,
        isRefinementMode,
        currentWorkflow: currentWorkflow, // Store for reference during processing
      },
    };

    // First, analyze intent without streaming
    const intentConfig = { ...config, recursionLimit: 5 };
    const intentResult = await analyzeIntentNode(updatedState, intentConfig);
    
    // Create state after intent analysis with null/undefined safety
    const stateAfterIntent: ConversationState = {
      ...updatedState,
      ...(intentResult && typeof intentResult === 'object' ? intentResult : {}),
      streaming: true,
    };

    // Check if this is a workflow request
    const isWorkflowRequest = stateAfterIntent.intent?.includes('workflow') || 
                             request.message.toLowerCase().includes('workflow') ||
                             request.message.toLowerCase().includes('create') ||
                             request.message.toLowerCase().includes('build') ||
                             request.message.toLowerCase().includes('process') ||
                             request.message.toLowerCase().includes('automate');
    
    log.info("🌊 Intent analyzed, starting streaming with workflow chunks", {
      sessionId,
      intent: stateAfterIntent.intent,
      confidence: stateAfterIntent.confidence,
      isWorkflowRequest,
      message: request.message.substring(0, 50)
    });

    // Use the enhanced streaming approach when workflows are involved
    if (isWorkflowRequest) {
      // Use enhanced streaming for parallel text and workflow generation
      const enhancedIterator = processEnhancedStreamingRequest(
        sessionId,
        userId,
        tenantId,
        request,
        stateAfterIntent,
        config
      );
      
      let workflowChunksSent = 0;
      let textComplete = false;
      let workflowComplete = false;
      let lastContent = '';
      let lastWorkflowSpec: any = null;
      let lastEnhancedChunk: any = null;
      
      // Process enhanced stream chunks
      for await (const enhancedChunk of enhancedIterator) {
        // Track the last enhanced chunk for final processing
        lastEnhancedChunk = enhancedChunk;
        
        // Convert enhanced chunk format to expected output format
        if (enhancedChunk.type === 'workflow_chunk' && enhancedChunk.workflowChunk) {
          workflowChunksSent++;
          
          log.info("🎯 Forwarding workflow chunk from enhanced stream", {
            sessionId,
            phase: enhancedChunk.workflowChunk.phase,
            progress: enhancedChunk.workflowChunk.progress,
            component: enhancedChunk.workflowChunk.component,
            chunkNumber: workflowChunksSent
          });
          
          // Track workflow completion
          if (enhancedChunk.workflowChunk.phase === 'complete') {
            workflowComplete = true;
            lastWorkflowSpec = enhancedChunk.workflowChunk.partialSpec || enhancedChunk.workflowSpec;
          }
          
          // Yield workflow chunk
          hasStreamedContent = true;
          yield {
            delta: '',
            content: lastContent || enhancedChunk.content || '',
            finished: false,
            processingTime: enhancedChunk.processingTime,
            type: 'workflow_chunk',
            workflowChunk: enhancedChunk.workflowChunk,
            action: enhancedChunk.action,
            workflowSpec: enhancedChunk.workflowSpec,
            state: stateAfterIntent,
          };
        } else if (enhancedChunk.type === 'text') {
          // Track text content
          if (enhancedChunk.content) {
            lastContent = enhancedChunk.content;
          }
          
          // Update final state
          if (enhancedChunk.state) {
            finalState = {
              ...stateAfterIntent,
              ...enhancedChunk.state,
            };
          }
          
          // Track text completion
          if (enhancedChunk.finished) {
            textComplete = true;
          }
          
          // Yield text chunk
          hasStreamedContent = true;
          yield {
            delta: enhancedChunk.delta || '',
            content: enhancedChunk.content || '',
            finished: false, // Don't mark finished until both streams complete
            processingTime: enhancedChunk.processingTime,
            action: enhancedChunk.action,
            conversationContext: enhancedChunk.conversationContext || {
              step: stateAfterIntent.currentStep || "generating_response",
              intent: stateAfterIntent.intent || "unknown",
              confidence: stateAfterIntent.confidence || 0.5,
            },
            readyToDeploy: enhancedChunk.readyToDeploy,
            workflowSpec: enhancedChunk.workflowSpec,
            recommendations: enhancedChunk.recommendations,
            finishReason: enhancedChunk.finishReason,
            state: stateAfterIntent,
          };
        }
        
        // Check if both streams are complete
        if (textComplete && (workflowComplete || workflowChunksSent >= 15)) {
          log.info("✅ Both streams complete, sending final chunk", {
            sessionId,
            textComplete,
            workflowComplete,
            totalWorkflowChunks: workflowChunksSent
          });
          
          // Send final chunk
          yield {
            delta: '',
            content: lastContent,
            finished: true,
            processingTime: Date.now() - startTime,
            action: lastEnhancedChunk?.action || stateAfterIntent.action,
            conversationContext: {
              step: stateAfterIntent.currentStep || "generating_response",
              intent: stateAfterIntent.intent || "unknown",
              confidence: stateAfterIntent.confidence || 0.5,
            },
            readyToDeploy: workflowComplete && !!lastWorkflowSpec,
            workflowSpec: lastWorkflowSpec,
            recommendations: lastEnhancedChunk?.recommendations,
            finishReason: "stop",
            state: stateAfterIntent,
          };
          break;
        }
      }
    } else {
      // For non-workflow requests, use regular streaming
      const streamingIterator = generateStreamingResponseNode(stateAfterIntent, config);
      
      for await (const chunk of streamingIterator) {
        hasStreamedContent = true;
        // Update final state with each chunk
        finalState = chunk.state ? {
          ...stateAfterIntent,
          ...chunk.state,
        } : stateAfterIntent;
        
        // Yield chunk in the expected format
        yield {
          delta: chunk.delta,
          content: chunk.content,
          finished: chunk.finished,
          processingTime: Date.now() - startTime,
          action: chunk.state?.action || stateAfterIntent.action,
          conversationContext: {
            step: chunk.state?.currentStep || stateAfterIntent.currentStep || "generating_response",
            intent: stateAfterIntent.intent || "unknown",
            confidence: stateAfterIntent.confidence || 0.5,
          },
          readyToDeploy: chunk.state?.readyToDeploy,
          workflowSpec: chunk.state?.workflowSpec,
          recommendations: chunk.state?.recommendations,
          finishReason: chunk.finished ? "stop" : undefined,
          state: finalState,
        };
        
        if (chunk.finished) {
          break;
        }
      }
    }
    
    log.info("✅ Streaming with chunks completed successfully", {
      sessionId,
      hasStreamedContent,
      finalLength: finalState?.finalResponse?.length || 0
    });

  } catch (error) {
    log.error("❌ Streaming with chunks failed", {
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
 * Clean implementation of streaming conversation processing (legacy)
 */
export async function* processStreamingRequestClean(
  sessionId: string,
  userId: string,
  tenantId: string,
  request: ProcessRequestDto,
  currentState: ConversationState,
  config: RunnableConfig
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
    });

    // Ensure currentState is properly initialized
    if (!currentState || typeof currentState !== 'object') {
      throw new Error('Invalid conversation state provided');
    }

    // Add user message to state with null/undefined safety
    const updatedState: ConversationState = {
      ...currentState,
      messages: [
        ...(Array.isArray(currentState.messages) ? currentState.messages : []),
        new HumanMessage(request.message),
      ],
      streaming: true,
    };

    log.info("🎯 Starting intent analysis for streaming request", {
      sessionId,
      messageCount: updatedState.messages.length
    });

    // First, analyze intent without streaming
    const intentConfig = { ...config, recursionLimit: 5 };
    const intentResult = await analyzeIntentNode(updatedState, intentConfig);
    
    // Create state after intent analysis with null/undefined safety
    const stateAfterIntent: ConversationState = {
      ...updatedState,
      ...(intentResult && typeof intentResult === 'object' ? intentResult : {}),
      streaming: true,
    };

    log.info("🌊 Intent analyzed, starting token-level streaming", {
      sessionId,
      intent: stateAfterIntent.intent,
      confidence: stateAfterIntent.confidence
    });

    // Now stream the response using the new streaming node
    const streamingIterator = generateStreamingResponseNode(stateAfterIntent, config);
    
    let hasStreamedContent = false;
    let finalState: ConversationState | null = null;

    // Stream tokens directly from the OpenAI streaming node
    for await (const chunk of streamingIterator) {
      hasStreamedContent = true;
      
      // Update final state with each chunk - add null/undefined safety
      if (chunk.state && typeof chunk.state === 'object') {
        finalState = {
          ...stateAfterIntent,
          ...chunk.state,
        };
      }

      // Yield chunk in the expected WebSocket format
      yield {
        delta: chunk.delta,
        content: chunk.content,
        finished: chunk.finished,
        processingTime: Date.now() - startTime,
        action: chunk.state?.action || stateAfterIntent.action,
        conversationContext: {
          step: chunk.state?.currentStep || stateAfterIntent.currentStep || "generating_response",
          intent: stateAfterIntent.intent || "unknown",
          confidence: stateAfterIntent.confidence || 0.5,
        },
        readyToDeploy: chunk.state?.readyToDeploy,
        workflowSpec: chunk.state?.workflowSpec,
        recommendations: chunk.state?.recommendations,
        finishReason: chunk.finished ? "stop" : undefined,
      };

      // Break after final chunk
      if (chunk.finished) {
        break;
      }
    }
    
    log.info("✅ Token-level streaming completed successfully", {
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