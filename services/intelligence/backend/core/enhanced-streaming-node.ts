/**
 * Enhanced streaming implementation with parallel text and workflow generation
 */

import { HumanMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import log from "encore.dev/log";
import {
  ConversationState,
  analyzeIntentNode,
  generateStreamingResponseNode,
} from "./conversation-graph";
import { WorkflowStreamingGenerator, WorkflowChunk } from "./workflow-streaming-generator";
import { generateProgressiveWorkflow, ProgressiveWorkflowChunk } from "./streaming-workflow-generator";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import { getLLMConfig } from "../config/llm.config";
import type { ProcessRequestDto } from "../dto";
import { incrementalStateTracker } from "./incremental-state-tracker";
import { synchronizedStateManager } from "./synchronized-state-manager";

export interface EnhancedStreamChunk {
  // Text streaming
  type: 'text' | 'workflow_chunk' | 'control';
  delta?: string;
  content?: string;
  finished?: boolean;
  
  // Workflow streaming  
  workflowChunk?: WorkflowChunk;
  workflowProgress?: number;
  workflowPhase?: string;
  
  // Metadata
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
  
  // Enhanced workflow revision context for streaming
  revisionContext?: {
    isRefinement: boolean;
    baseWorkflowId?: string;
    baseVersion?: number;
    targetVersion?: number;
    changeType: 'create' | 'refine' | 'regenerate' | 'validate';
    preservedElements?: string[];
    modifiedElements?: string[];
  };
}

/**
 * Get configured LLM instance for LangChain
 */
function getLLMInstance(): ChatOpenAI | AzureChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  // Prefer Azure OpenAI for streaming capabilities
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: config.openai.temperature,
      maxTokens: config.openai.maxTokens,
      streaming: true,
      timeout: config.openai.timeout,
    };

    // Configure for Azure OpenAI if using Azure
    if (config.openai.apiType === 'azure' && config.openai.endpoint) {
      // Extract instance name from endpoint URL
      const instanceName = config.openai.endpoint
        .replace('https://', '')
        .replace('.openai.azure.com/', '')
        .replace('.openai.azure.com', '');
      
      log.info("Configuring Azure OpenAI for workflow generation", {
        endpoint: config.openai.endpoint,
        instanceName,
        deploymentName: config.openai.deploymentName,
        apiVersion: config.openai.apiVersion,
        model: llmConfig.model,
        hasApiKey: !!config.openai.apiKey,
        apiKeyLength: config.openai.apiKey?.length || 0
      });
      
      // Use AzureChatOpenAI for Azure deployments
      return new AzureChatOpenAI({
        azureOpenAIApiKey: config.openai.apiKey,
        azureOpenAIApiInstanceName: instanceName,
        azureOpenAIApiDeploymentName: config.openai.deploymentName,
        azureOpenAIApiVersion: config.openai.apiVersion,
        model: llmConfig.model,
        temperature: llmConfig.temperature,
        maxTokens: llmConfig.maxTokens,
        timeout: llmConfig.timeout,
        streaming: true,
      });
    } else {
      llmConfig.openAIApiKey = config.openai.apiKey;
      if (config.openai.baseURL) {
        llmConfig.openAIApiBase = config.openai.baseURL;
      }
      
      log.info("Configuring standard OpenAI for workflow generation", {
        model: llmConfig.model,
        baseURL: config.openai.baseURL
      });
      
      return new ChatOpenAI(llmConfig);
    }
  } else if (config.anthropic.apiKey) {
    log.info("Configuring Anthropic for workflow generation", {
      model: config.anthropic.model
    });
    
    return new ChatAnthropic({
      model: config.anthropic.model,
      anthropicApiKey: config.anthropic.apiKey,
      temperature: config.anthropic.temperature,
      maxTokens: config.anthropic.maxTokens,
      streaming: true,
      timeout: config.anthropic.timeout,
    });
  } else {
    log.warn("No LLM API key configured, using fallback model");
    return new ChatOpenAI({
      model: 'gpt-3.5-turbo',
      temperature: 0.7,
      maxTokens: 1000,
      streaming: true,
    });
  }
}

/**
 * Enhanced streaming that runs text and workflow generation in parallel
 */
export async function* processEnhancedStreamingRequest(
  sessionId: string,
  userId: string,
  tenantId: string,
  request: ProcessRequestDto,
  currentState: ConversationState,
  config: RunnableConfig
): AsyncIterableIterator<EnhancedStreamChunk> {
  const startTime = Date.now();

  try {
    log.info("🚀 Starting enhanced streaming with parallel workflow generation", {
      sessionId,
      userId,
      tenantId,
      messageLength: request.message.length,
    });

    // Add user message to state
    const updatedState: ConversationState = {
      ...currentState,
      messages: [
        ...currentState.messages,
        new HumanMessage(request.message),
      ],
      streaming: true,
    };

    // Track message addition
    await incrementalStateTracker.trackMessage(
      sessionId,
      new HumanMessage(request.message),
      updatedState,
      config
    );

    // Analyze intent first
    const intentConfig = { ...config, recursionLimit: 5 };
    const intentResult = await analyzeIntentNode(updatedState, intentConfig);
    
    const stateAfterIntent: ConversationState = {
      ...updatedState,
      ...intentResult,
      streaming: true,
    };

    // Track step transition
    if (updatedState.currentStep !== stateAfterIntent.currentStep) {
      await incrementalStateTracker.trackStepTransition(
        sessionId,
        updatedState.currentStep,
        stateAfterIntent.currentStep,
        stateAfterIntent,
        config
      );
    }

    log.info("🎯 Intent analyzed, starting parallel streaming", {
      sessionId,
      intent: stateAfterIntent.intent,
      confidence: stateAfterIntent.confidence
    });

    // Check if this is a workflow refinement session
    const isRefinementSession = stateAfterIntent.metadata?.isRefinementSession;
    const baseWorkflowId = stateAfterIntent.metadata?.originalWorkflowId;
    const baseVersion = stateAfterIntent.metadata?.baseVersion;
    
    // Determine if we should generate workflow in parallel
    const shouldGenerateWorkflow = isRefinementSession ||
                                   stateAfterIntent.intent?.includes('workflow') || 
                                   request.message.toLowerCase().includes('workflow') ||
                                   request.message.toLowerCase().includes('create') ||
                                   request.message.toLowerCase().includes('build') ||
                                   request.message.toLowerCase().includes('process') ||
                                   request.message.toLowerCase().includes('automate') ||
                                   stateAfterIntent.action === 'workflow_creation';

    if (isRefinementSession) {
      log.info("🔄 Detected workflow refinement session", {
        sessionId,
        baseWorkflowId,
        baseVersion,
        currentWorkflowSpec: !!stateAfterIntent.workflowSpec,
      });
    }

    // Start text streaming immediately
    const textStreamingIterator = generateStreamingResponseNode(stateAfterIntent, config);
    
    // Start workflow generation in parallel if needed
    let workflowGenerator: AsyncIterableIterator<ProgressiveWorkflowChunk> | null = null;
    if (shouldGenerateWorkflow) {
      const llm = getLLMInstance();  // Get LangChain LLM instance (ChatOpenAI or AzureChatOpenAI)
      
      // Use the progressive workflow generator that actually works
      workflowGenerator = generateProgressiveWorkflow(
        stateAfterIntent,
        request.message,
        llm,
        stateAfterIntent.workflowSpec // Pass existing spec for refinement
      );
    }

    // Merge streams using real-time approach for proper parallel handling
    yield* mergeStreamsRealTime(
      textStreamingIterator,
      workflowGenerator,
      stateAfterIntent,
      startTime
    );

    log.info("✅ Enhanced streaming completed successfully", {
      sessionId,
      hadWorkflowGeneration: !!workflowGenerator
    });

  } catch (error) {
    log.error("❌ Enhanced streaming failed", {
      sessionId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    });

    yield {
      type: 'text',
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
 * Merge text and workflow streams efficiently
 */
async function* mergeTextAndWorkflowStreams(
  textIterator: AsyncIterableIterator<any>,
  workflowIterator: AsyncIterableIterator<WorkflowChunk> | null,
  state: ConversationState,
  startTime: number
): AsyncIterableIterator<EnhancedStreamChunk> {
  
  let textComplete = false;
  let workflowComplete = false;
  let lastTextChunk: any = null;
  let lastWorkflowSpec: any = null;
  
  // Create async generator wrappers that we can iterate
  const textGenerator = (async function* () {
    try {
      for await (const chunk of textIterator) {
        lastTextChunk = chunk;
        yield { type: 'text' as const, chunk };
        if (chunk.finished) {
          textComplete = true;
          break;
        }
      }
      textComplete = true;
    } catch (error) {
      log.error("Error in text stream", { error });
      textComplete = true;
    }
  })();
  
  const workflowGenerator = workflowIterator ? (async function* () {
    try {
      for await (const chunk of workflowIterator) {
        if (chunk.partialSpec) {
          lastWorkflowSpec = chunk.partialSpec;
        }
        yield { type: 'workflow' as const, chunk };
        if (chunk.phase === 'complete') {
          workflowComplete = true;
          break;
        }
      }
      workflowComplete = true;
    } catch (error) {
      log.error("Error in workflow stream", { error });
      workflowComplete = true;
    }
  })() : null;
  
  // If no workflow iterator, mark as complete
  if (!workflowIterator) {
    workflowComplete = true;
  }
  
  // Process both streams concurrently
  const textPromises: Promise<any>[] = [];
  const workflowPromises: Promise<any>[] = [];
  
  // Create promises for next chunks
  const getNextTextChunk = () => textGenerator.next();
  const getNextWorkflowChunk = () => workflowGenerator ? workflowGenerator.next() : Promise.resolve({ done: true, value: null });
  
  // Keep track of pending promises
  let pendingTextPromise: Promise<any> | null = null;
  let pendingWorkflowPromise: Promise<any> | null = null;
  
  while (!textComplete || !workflowComplete) {
    try {
      // Start fetching if not already fetching
      if (!pendingTextPromise && !textComplete) {
        pendingTextPromise = getNextTextChunk();
      }
      if (!pendingWorkflowPromise && !workflowComplete) {
        pendingWorkflowPromise = getNextWorkflowChunk();
      }
      
      // Build array of active promises
      const activePromises: Promise<any>[] = [];
      if (pendingTextPromise) {
        activePromises.push(pendingTextPromise.then(result => ({ source: 'text', result })));
      }
      if (pendingWorkflowPromise) {
        activePromises.push(pendingWorkflowPromise.then(result => ({ source: 'workflow', result })));
      }
      
      // If no active promises, we're done
      if (activePromises.length === 0) {
        break;
      }
      
      // Wait for the next available chunk
      const { source, result } = await Promise.race(activePromises);
      
      if (source === 'text' && !result.done) {
        const { chunk } = result.value;
        pendingTextPromise = null; // Clear the promise so we can fetch next
        
        yield {
          type: 'text',
          delta: chunk.delta,
          content: chunk.content,
          finished: false, // Don't mark finished until both streams are done
          processingTime: Date.now() - startTime,
          action: chunk.state?.action || state.action,
          conversationContext: {
            step: chunk.state?.currentStep || state.currentStep || "generating_response",
            intent: state.intent || "unknown",
            confidence: state.confidence || 0.5,
          },
          readyToDeploy: chunk.state?.readyToDeploy,
          workflowSpec: chunk.state?.workflowSpec || lastWorkflowSpec,
          recommendations: chunk.state?.recommendations,
          finishReason: chunk.finished ? "stop" : undefined,
        };
        
        if (chunk.finished) {
          textComplete = true;
        }
      } else if (source === 'text' && result.done) {
        textComplete = true;
        pendingTextPromise = null;
      } else if (source === 'workflow' && !result.done) {
        const { chunk } = result.value;
        pendingWorkflowPromise = null; // Clear the promise so we can fetch next
        
        yield {
          type: 'workflow_chunk',
          workflowChunk: chunk,
          workflowProgress: chunk.progress,
          workflowPhase: chunk.phase,
          processingTime: Date.now() - startTime,
          action: state.action,
          conversationContext: {
            step: `workflow_${chunk.phase}`,
            intent: state.intent || "workflow_creation",
            confidence: state.confidence || 0.8,
          },
          readyToDeploy: chunk.phase === 'complete' && chunk.isValid,
          workflowSpec: chunk.partialSpec || lastWorkflowSpec,
        };
        
        if (chunk.phase === 'complete') {
          workflowComplete = true;
        }
      } else if (source === 'workflow' && result.done) {
        workflowComplete = true;
        pendingWorkflowPromise = null;
      }
      
      // Small delay to prevent overwhelming the client
      if (!textComplete || !workflowComplete) {
        await new Promise(resolve => setTimeout(resolve, 5));
      }
      
    } catch (error) {
      log.error("Error in stream merging", { 
        error: error instanceof Error ? error.message : String(error),
        textComplete,
        workflowComplete
      });
      break;
    }
  }
  
  // Send final completion chunk
  if (textComplete && workflowComplete) {
    yield {
      type: 'text',
      delta: '',
      content: lastTextChunk?.content || '',
      finished: true,
      processingTime: Date.now() - startTime,
      action: state.action,
      conversationContext: {
        step: state.currentStep || "completed",
        intent: state.intent || "unknown",
        confidence: state.confidence || 0.5,
      },
      readyToDeploy: !!lastWorkflowSpec,
      workflowSpec: lastWorkflowSpec,
      finishReason: "stop",
    };
  }
}

/**
 * Helper to consume async iterator into array
 */
async function consumeAsyncIterator<T>(iterator: AsyncIterableIterator<T>): Promise<T[]> {
  const chunks: T[] = [];
  try {
    for await (const chunk of iterator) {
      chunks.push(chunk);
    }
  } catch (error) {
    log.warn("Error consuming async iterator", { error });
  }
  return chunks;
}

/**
 * Alternative approach using Promise.race for real-time merging
 */
export async function* mergeStreamsRealTime(
  textIterator: AsyncIterableIterator<any>,
  workflowIterator: AsyncIterableIterator<ProgressiveWorkflowChunk> | null,
  state: ConversationState,
  startTime: number
): AsyncIterableIterator<EnhancedStreamChunk> {
  
  const activeIterators = new Map<string, AsyncIterableIterator<any>>();
  activeIterators.set('text', textIterator);
  if (workflowIterator) {
    activeIterators.set('workflow', workflowIterator);
  }
  
  const pendingPromises = new Map<string, Promise<{ value: any; done: boolean }>>();
  let textComplete = false;
  let workflowComplete = false;
  let workflowChunkCount = 0;
  
  // Initialize promises
  for (const [key, iterator] of activeIterators) {
    pendingPromises.set(key, iterator.next());
  }
  
  while (pendingPromises.size > 0) {
    // Race all pending promises
    const raceEntries = Array.from(pendingPromises.entries()).map(
      ([key, promise]) => promise.then(result => ({ key, result }))
    );
    
    const { key, result } = await Promise.race(raceEntries);
    
    if (result.done) {
      // Iterator is complete
      log.info(`Stream ${key} completed`, { key, workflowChunkCount });
      
      if (key === 'text') {
        textComplete = true;
      } else if (key === 'workflow') {
        workflowComplete = true;
      }
      
      pendingPromises.delete(key);
      activeIterators.delete(key);
      
      // If text is done but workflow isn't, continue processing workflow
      if (textComplete && !workflowComplete && pendingPromises.has('workflow')) {
        log.info("Text complete, continuing with workflow chunks", { workflowChunkCount });
        continue;
      }
    } else {
      // Process the chunk
      if (key === 'text') {
        const textChunk = result.value;
        yield {
          type: 'text',
          delta: textChunk.delta,
          content: textChunk.content,
          finished: textChunk.finished && (!workflowIterator || workflowComplete),
          processingTime: Date.now() - startTime,
          action: textChunk.state?.action || state.action,
          conversationContext: {
            step: textChunk.state?.currentStep || state.currentStep || "generating_response",
            intent: state.intent || "unknown",
            confidence: state.confidence || 0.5,
          },
          readyToDeploy: textChunk.state?.readyToDeploy,
          workflowSpec: textChunk.state?.workflowSpec,
          recommendations: textChunk.state?.recommendations,
          finishReason: textChunk.finished && (!workflowIterator || workflowComplete) ? "stop" : undefined,
        };
        
        // Mark text as complete if chunk says it's finished
        if (textChunk.finished) {
          textComplete = true;
        }
      } else if (key === 'workflow') {
        const progressiveChunk = result.value as ProgressiveWorkflowChunk;
        workflowChunkCount++;
        
        // Convert ProgressiveWorkflowChunk to WorkflowChunk format with revision context
        const workflowChunk: WorkflowChunk = {
          type: 'workflow_chunk',
          phase: progressiveChunk.phase,
          component: progressiveChunk.component,
          data: progressiveChunk.data,
          partialSpec: progressiveChunk.partialSpec,
          progress: progressiveChunk.progress,
          isValid: progressiveChunk.isValid,
          timestamp: progressiveChunk.timestamp,
          // Add revision information for workflow refinement tracking
          revisionInfo: state.metadata?.isRefinementSession ? {
            version: (state.metadata.baseVersion || 0) + 1,
            parentVersion: state.metadata.baseVersion,
            changes: progressiveChunk.changes || [],
            isIncremental: true,
            baseWorkflowId: state.metadata.originalWorkflowId,
          } : {
            version: 1,
            changes: [],
            isIncremental: false,
          }
        };
        
        log.info("Yielding workflow chunk", {
          phase: workflowChunk.phase,
          progress: workflowChunk.progress,
          chunkNumber: workflowChunkCount,
          hasStates: progressiveChunk.partialSpec?.states?.length || 0,
          hasFunctions: progressiveChunk.partialSpec?.functions?.length || 0,
          isRefinement: !!state.metadata?.isRefinementSession,
        });
        
        yield {
          type: 'workflow_chunk',
          workflowChunk,
          workflowProgress: workflowChunk.progress,
          workflowPhase: workflowChunk.phase,
          processingTime: Date.now() - startTime,
          action: state.action,
          conversationContext: {
            step: `workflow_${workflowChunk.phase}`,
            intent: state.intent || (state.metadata?.isRefinementSession ? "workflow_refinement" : "workflow_creation"),
            confidence: state.confidence || 0.8,
          },
          readyToDeploy: workflowChunk.phase === 'complete' && workflowChunk.isValid,
          workflowSpec: workflowChunk.partialSpec, // Always send partial spec for progressive rendering
          // Add revision context for enhanced streaming responses
          revisionContext: {
            isRefinement: !!state.metadata?.isRefinementSession,
            baseWorkflowId: state.metadata?.originalWorkflowId,
            baseVersion: state.metadata?.baseVersion,
            targetVersion: state.metadata?.isRefinementSession ? (state.metadata.baseVersion || 0) + 1 : 1,
            changeType: state.metadata?.isRefinementSession ? 'refine' : 'create',
            preservedElements: state.entities?.refinementContext?.preserveExisting ? 
              Object.keys(state.workflowSpec || {}).filter(key => 
                !progressiveChunk.changes?.includes(key)
              ) : [],
            modifiedElements: progressiveChunk.changes || [],
          },
        };
        
        // Mark workflow as complete if we hit the complete phase
        if (workflowChunk.phase === 'complete' || workflowChunk.progress === 100) {
          workflowComplete = true;
          
          // Track complete workflow
          if (workflowChunk.partialSpec && workflowChunk.isValid) {
            const config: RunnableConfig = {
              configurable: {
                thread_id: state.sessionId,
                user_id: state.userId,
                tenant_id: state.tenantId,
              },
            };
            
            await incrementalStateTracker.trackWorkflow(
              state.sessionId,
              workflowChunk.partialSpec,
              'Workflow generated via streaming',
              state,
              config
            );
            
            log.info("📋 Tracked complete workflow", {
              sessionId: state.sessionId,
              hasStates: workflowChunk.partialSpec.states?.length || 0,
              hasFunctions: workflowChunk.partialSpec.functions?.length || 0,
            });
          }
        }
      }
      
      // Queue next chunk from this iterator
      const iterator = activeIterators.get(key);
      if (iterator && !result.done) {
        pendingPromises.set(key, iterator.next());
      }
    }
  }
  
  // Log completion status
  log.info("Stream merging complete", {
    textComplete,
    workflowComplete,
    totalWorkflowChunks: workflowChunkCount
  });
}