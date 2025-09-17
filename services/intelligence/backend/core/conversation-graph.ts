/**
 * LangGraph Conversation Graph
 * Replaces XState with native LangGraph workflow for conversation management
 */

import { StateGraph, END, START } from "@langchain/langgraph";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import { HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import { BaseMessage } from "@langchain/core/messages";
import { RunnableConfig } from "@langchain/core/runnables";
import log from "encore.dev/log";
import { getLLMConfig } from "../config/llm.config";
import { traceable } from "langsmith/traceable";
import type { ProcessRequestDto } from "../dto";
import { generateProgressiveWorkflow, type ProgressiveWorkflowChunk } from "./streaming-workflow-generator";

/**
 * Safely get the type of a message
 */
function getMessageType(message: any): string {
  // Check if it has _getType method
  if (typeof message?._getType === 'function') {
    return message._getType();
  }
  // Check if it's an instance of a known message class
  if (message instanceof HumanMessage) return 'human';
  if (message instanceof AIMessage) return 'ai';
  if (message instanceof SystemMessage) return 'system';
  // Check for type property
  if (message?.type) return message.type;
  // Check for role property (common in plain objects)
  if (message?.role === 'user') return 'human';
  if (message?.role === 'assistant') return 'ai';
  if (message?.role === 'system') return 'system';
  // Check constructor id
  if (message?.id?.[2] === 'HumanMessage') return 'human';
  if (message?.id?.[2] === 'AIMessage') return 'ai';
  if (message?.id?.[2] === 'SystemMessage') return 'system';
  // Default
  return 'unknown';
}

// Define conversation state structure
export interface ConversationState {
  // Core state information
  sessionId: string;
  userId: string;
  tenantId: string;
  
  // Conversation flow
  messages: BaseMessage[];
  currentStep: string;
  intent?: string;
  confidence: number;
  
  // Context and entities
  entities: Record<string, any>;
  requirements: Record<string, any>;
  workflowSpec?: Record<string, any>;
  workflowDrafts?: Array<{
    version: number;
    generatedAt: string;
    triggerMessage: string;
    specification: Record<string, any>;
    changes?: string[]; // Track what changed in this version
    refinementNotes?: string; // Notes about what was refined
  }>; // Track multiple workflow drafts with change tracking
  currentWorkflowVersion?: number; // Track which version is current
  recommendations?: Array<Record<string, any>>;
  
  // Metadata
  progress: {
    completionPercentage: number;
    currentPhase: string;
    remainingTasks: number;
  };
  metadata: Record<string, any>;
  
  // Error handling
  errorCount: number;
  retryCount: number;
  
  // Final response
  finalResponse?: string;
  action?: string;
  readyToDeploy: boolean;
  
  // Streaming metadata
  streaming?: boolean;
  streamComplete?: boolean;
}

// Initialize conversation state
export function createInitialState(
  sessionId: string,
  userId: string,
  tenantId: string,
  request?: ProcessRequestDto
): ConversationState {
  // Extract current workflow context if provided
  const currentWorkflow = request?.context?.currentWorkflow;
  const refinementContext = request?.context?.refinementContext;
  
  // Initialize workflow-related state based on context
  let workflowState: Partial<ConversationState> = {};
  
  if (currentWorkflow) {
    // This is a workflow refinement session
    workflowState = {
      workflowSpec: currentWorkflow.specification,
      workflowDrafts: [{
        version: currentWorkflow.versionInfo.currentVersion,
        generatedAt: currentWorkflow.versionInfo.lastModifiedAt,
        triggerMessage: refinementContext?.changeDescription || "Base workflow",
        specification: currentWorkflow.specification,
        changes: [],
        refinementNotes: "Existing workflow loaded for refinement",
      }],
      currentWorkflowVersion: currentWorkflow.versionInfo.currentVersion,
      currentStep: "refining_workflow", // Start with refinement instead of analyzing intent
      progress: {
        completionPercentage: 50, // Already have a workflow, so we're halfway there
        currentPhase: "workflow_refinement",
        remainingTasks: 3, // Fewer tasks needed for refinement
      },
    };
    
    log.info("Initialized conversation state with existing workflow for refinement", {
      sessionId,
      workflowId: currentWorkflow.workflowId,
      currentVersion: currentWorkflow.versionInfo.currentVersion,
      preserveExisting: refinementContext?.preserveExisting,
    });
  }

  return {
    sessionId,
    userId,
    tenantId,
    messages: [],
    currentStep: "analyzing_intent",
    confidence: 0,
    entities: {
      ...request?.context || {},
      // Include workflow context in entities for LLM processing
      currentWorkflow: currentWorkflow ? {
        id: currentWorkflow.workflowId,
        name: currentWorkflow.metadata?.name,
        version: currentWorkflow.versionInfo.currentVersion,
        isRefinement: true,
      } : undefined,
      refinementContext: refinementContext,
    },
    requirements: {},
    progress: {
      completionPercentage: 0,
      currentPhase: "initialization",
      remainingTasks: 5,
    },
    metadata: {
      // Store workflow metadata for context
      originalWorkflowId: currentWorkflow?.workflowId,
      isRefinementSession: !!currentWorkflow,
      baseVersion: currentWorkflow?.versionInfo.currentVersion,
    },
    errorCount: 0,
    retryCount: 0,
    readyToDeploy: false,
    // Override defaults with workflow-specific state
    ...workflowState,
  };
}

/**
 * Get configured LLM instance based on provider preference
 */
function getLLMInstance(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  // Prefer Azure OpenAI for streaming capabilities
  if (config.openai.apiKey) {
    // For Azure OpenAI, we need to use the deployment name as the model
    // and configure the Azure-specific parameters correctly
    const llmConfig: any = {
      // Use deployment name for Azure OpenAI, not the generic model name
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
      
      log.info("Configuring Azure OpenAI for LangGraph", {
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
      // Standard OpenAI configuration
      llmConfig.openAIApiKey = config.openai.apiKey;
      if (config.openai.baseURL) {
        llmConfig.openAIApiBase = config.openai.baseURL;
      }
      
      log.info("Configuring standard OpenAI for LangGraph", {
        model: llmConfig.model,
        baseURL: config.openai.baseURL
      });
      
      return new ChatOpenAI(llmConfig);
    }
  } else if (config.anthropic.apiKey) {
    log.info("Configuring Anthropic for LangGraph", {
      model: config.anthropic.model
    });
    
    return new ChatAnthropic({
      model: config.anthropic.model,
      anthropicApiKey: config.anthropic.apiKey,
      temperature: config.anthropic.temperature,
      maxTokens: config.anthropic.maxTokens,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured - please set OPENAI_API_KEY or ANTHROPIC_API_KEY");
  }
}

/**
 * Node: Analyze Intent
 * Entry point for all conversations - analyzes user intent
 */
export const analyzeIntentNode = traceable(async function analyzeIntentNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  log.info("🔍 Analyzing intent", { 
    sessionId: state.sessionId,
    messageCount: state.messages.length,
    streaming: state.streaming
  });

  try {
    const llm = getLLMInstance();
    
    // Get the latest user message
    const userMessage = state.messages.filter(m => getMessageType(m) === "human").slice(-1)[0];
    if (!userMessage) {
      throw new Error("No user message found");
    }

    const userMessageText = userMessage.content.toString();

    // Create enhanced intent analysis prompt
    const systemPrompt = new SystemMessage(`You are an expert AI assistant specializing in workflow automation and business process analysis.

Your role is to analyze user messages and determine their intent for creating, modifying, or discussing workflow automations.

Analyze the user's message and respond with a JSON object containing:
{
  "primary_intent": string, // one of: create_workflow, modify_workflow, get_recommendations, ask_question, request_help, general_conversation
  "confidence": number, // 0.0 to 1.0 (be generous with workflow-related confidence)
  "workflow_related": boolean, // true if user mentions automation, workflow, process, tasks, etc.
  "entities": {
    "workflow_type": string, // if mentioned (e.g., "data processing", "email automation", "approval process")
    "frequency": string, // if mentioned (e.g., "daily", "weekly", "monthly", "triggered")
    "tools_mentioned": string[], // any specific tools or systems mentioned
    "requirements": string[] // specific requirements or constraints mentioned
  },
  "reasoning": string, // brief explanation of your analysis
  "keywords_found": string[] // important keywords that influenced your decision
}

Important guidelines:
- If the user mentions "workflow", "automation", "process", "automate", "schedule", "trigger", etc., set workflow_related to true
- Be generous with confidence scores for workflow-related messages (minimum 0.7)
- Extract all relevant entities even if mentioned casually
- For create_workflow intent, confidence should be 0.8+ if they describe any process or automation need`);

    const messages = [
      systemPrompt,
      new HumanMessage(`Analyze this message and extract workflow-related intent: "${userMessageText}"`),
    ];

    const response = await llm.invoke(messages, { timeout: 15000 });
    
    // Parse the JSON response
    let analysisResult;
    try {
      const cleanContent = response.content.toString().replace(/```json|```/g, '').trim();
      analysisResult = JSON.parse(cleanContent);
      
      // Ensure confidence is reasonable for workflow-related queries
      if (analysisResult.workflow_related && analysisResult.confidence < 0.6) {
        analysisResult.confidence = 0.7; // Boost confidence for workflow-related queries
        log.info("Boosted confidence for workflow-related query", { 
          originalConfidence: analysisResult.confidence,
          newConfidence: 0.7 
        });
      }
      
    } catch (parseError) {
      log.warn("Failed to parse intent analysis JSON, using enhanced fallback", { 
        content: response.content,
        error: parseError 
      });
      
      // Enhanced fallback analysis based on keywords
      const lowerMessage = userMessageText.toLowerCase();
      const workflowKeywords = ['workflow', 'automation', 'automate', 'process', 'schedule', 'trigger', 'task', 'pipeline'];
      const hasWorkflowKeywords = workflowKeywords.some(keyword => lowerMessage.includes(keyword));
      
      analysisResult = {
        primary_intent: hasWorkflowKeywords ? "create_workflow" : "ask_question",
        confidence: hasWorkflowKeywords ? 0.7 : 0.5,
        workflow_related: hasWorkflowKeywords,
        entities: {
          workflow_type: "",
          frequency: "",
          tools_mentioned: [],
          requirements: []
        },
        reasoning: `Fallback analysis - detected ${hasWorkflowKeywords ? 'workflow' : 'general'} intent from keywords`,
        keywords_found: workflowKeywords.filter(keyword => lowerMessage.includes(keyword))
      };
    }

    log.info("✅ Intent analyzed with enhanced context", {
      sessionId: state.sessionId,
      intent: analysisResult.primary_intent,
      confidence: analysisResult.confidence,
      workflowRelated: analysisResult.workflow_related,
      keywordsFound: analysisResult.keywords_found || [],
      entitiesExtracted: Object.keys(analysisResult.entities || {}).length
    });

    return {
      intent: analysisResult.primary_intent,
      confidence: analysisResult.confidence,
      entities: { 
        ...state.entities, 
        ...analysisResult.entities,
        originalMessage: userMessageText,
        keywordsFound: analysisResult.keywords_found || []
      },
      metadata: { 
        ...state.metadata, 
        intentAnalysis: analysisResult,
        analysisTimestamp: new Date().toISOString()
      },
      currentStep: determineNextStep(analysisResult),
      progress: updateProgress("analyzing_intent", state.progress),
    };
  } catch (error) {
    log.error("❌ Intent analysis failed", { 
      sessionId: state.sessionId, 
      error: error instanceof Error ? error.message : String(error) 
    });

    return {
      errorCount: state.errorCount + 1,
      currentStep: state.errorCount >= 2 ? "error_handling" : "analyzing_intent",
      intent: "unknown",
      confidence: 0.1,
      entities: { ...state.entities },
      metadata: { ...state.metadata, analysisError: error instanceof Error ? error.message : String(error) }
    };
  }
}, {
  name: "analyze_intent_node",
  run_type: "chain",
  tags: ["intent", "analysis"],
})

/**
 * Node: Generate Streaming Response  
 * New streaming-first node that yields tokens in real-time from OpenAI
 */
export async function* generateStreamingResponseNode(
  state: ConversationState,
  config?: RunnableConfig
): AsyncIterableIterator<{
  delta: string;
  content: string;
  finished: boolean;
  state: Partial<ConversationState>;
}> {
  log.info("🌊 Starting token-level streaming response generation", { 
    sessionId: state.sessionId,
    intent: state.intent,
    streaming: true
  });

  try {
    const llm = getLLMInstance();
    
    // Build context-aware system prompt
    const systemPrompt = buildSystemPrompt(state);
    
    // Get the latest user message for context
    const userMessage = state.messages.filter(m => getMessageType(m) === "human").slice(-1)[0];
    if (!userMessage) {
      throw new Error("No user message found");
    }

    // Build conversation history
    const conversationMessages = [
      new SystemMessage(systemPrompt),
      ...state.messages.slice(-5), // Keep last 5 messages for context
    ];

    // Determine action based on intent
    const action = determineActionFromIntent(state.intent || "unknown");
    
    // Check if we should generate workflow
    const userMessageText = userMessage.content.toString();
    
    // Check if this is a refinement request  
    const isRefinementRequest = detectRefinementIntent(userMessageText, state) || 
                               state.metadata?.conversationStep === 'refinement';
    
    const hasWorkflowType = state.entities.workflow_type || 
                            userMessageText.match(/(e-commerce|order|customer|payment|inventory|shipping|email|notification|process|automat|workflow|business|stripe|fedex|sendgrid|slack|rollback|error)/i);
    const hasActionableContent = userMessageText.match(/(validate|check|send|process|handle|retry|error|add|include|create|generate|build|automat)/i) ||
                                 userMessageText.length > 30 ||
                                 Object.keys(state.requirements).length > 0;
    const shouldGenerateWorkflow = (hasWorkflowType && hasActionableContent) || isRefinementRequest;
    
    // Start workflow generation in parallel (non-blocking)
    let workflowGenerator: AsyncIterableIterator<ProgressiveWorkflowChunk> | null = null;
    let workflowSpec: any = undefined;
    let updatedWorkflowDrafts = state.workflowDrafts || [];
    let workflowChunks: ProgressiveWorkflowChunk[] = [];
    let workflowGenerationStarted = false;
    
    if (shouldGenerateWorkflow) {
      const wantsNewWorkflow = userMessageText.match(/^(create|build|make|design|i need|i want|start)\s+(a\s+)?(new\s+)?workflow/i);
      const isFirstMessage = state.messages.length <= 2;
      // Check if we have a currentWorkflow from the frontend (passed via metadata)
      const currentWorkflowFromFrontend = state.metadata?.currentWorkflow;
      
      const latestDraft = updatedWorkflowDrafts.length > 0 ? 
        updatedWorkflowDrafts[updatedWorkflowDrafts.length - 1] : null;
      
      // Use currentWorkflow from frontend if provided and in refinement mode
      const previousSpec = (isRefinementRequest && currentWorkflowFromFrontend) ? 
        currentWorkflowFromFrontend :
        (isRefinementRequest && latestDraft) ? 
          latestDraft.specification : 
          (!wantsNewWorkflow && !isFirstMessage && latestDraft) ? 
            latestDraft.specification : null;
      
      if (isRefinementRequest && currentWorkflowFromFrontend) {
        log.info("📝 Using current workflow from frontend for streaming refinement", {
          sessionId: state.sessionId,
          workflowId: currentWorkflowFromFrontend.id,
          workflowName: currentWorkflowFromFrontend.name,
          stateCount: currentWorkflowFromFrontend.states?.length || 0
        });
      }
      
      log.info("🎯 Starting parallel workflow generation", {
        sessionId: state.sessionId,
        shouldGenerate: shouldGenerateWorkflow,
        hasWorkflowType,
        hasActionableContent,
        isRefinement: !!previousSpec,
        isRefinementRequest,
        conversationStep: state.metadata?.conversationStep,
        existingDrafts: updatedWorkflowDrafts.length
      });
      
      // Start progressive workflow generation
      workflowGenerator = generateProgressiveWorkflow(
        state,
        userMessageText,
        llm,
        previousSpec
      );
      workflowGenerationStarted = true;
    }
    
    // Start OpenAI token streaming
    const stream = await llm.stream(conversationMessages, {
      timeout: 30000,
    });

    let accumulatedContent = "";
    let tokenCount = 0;
    let workflowComplete = false;
    
    // Create async iterators for both streams
    const textIterator = stream[Symbol.asyncIterator]();
    let workflowIterator: AsyncIterator<ProgressiveWorkflowChunk> | null = null;
    if (workflowGenerator) {
      workflowIterator = workflowGenerator[Symbol.asyncIterator]();
    }

    // Stream tokens with interleaved workflow chunks using a simpler approach
    let workflowChunkIndex = 0;
    let workflowChunkBuffer: ProgressiveWorkflowChunk[] = [];
    
    // Start workflow generation async but don't wait for it
    if (workflowGenerator) {
      (async () => {
        try {
          for await (const workflowChunk of workflowGenerator!) {
            workflowChunkBuffer.push(workflowChunk);
            
            log.info("📋 Workflow chunk buffered", {
              sessionId: state.sessionId,
              phase: workflowChunk.phase,
              progress: workflowChunk.progress,
              component: workflowChunk.component,
              buffered: workflowChunkBuffer.length
            });
            
            if (workflowChunk.phase === 'complete') {
              workflowComplete = true;
              workflowSpec = workflowChunk.data;
              
              updatedWorkflowDrafts.push({
                version: updatedWorkflowDrafts.length + 1,
                generatedAt: new Date().toISOString(),
                triggerMessage: userMessageText.substring(0, 100),
                specification: workflowSpec,
                changes: [],
                refinementNotes: undefined
              });
              break;
            }
          }
        } catch (error) {
          log.warn("⚠️ Workflow generation error", {
            sessionId: state.sessionId,
            error: error instanceof Error ? error.message : String(error)
          });
        }
      })();
    }

    // Stream tokens and periodically check for workflow chunks
    for await (const chunk of stream) {
      const delta = chunk.content?.toString() || "";
      
      if (delta) {
        accumulatedContent += delta;
        tokenCount++;
        
        // Check if we have new workflow chunks to yield
        while (workflowChunkIndex < workflowChunkBuffer.length) {
          const workflowChunk = workflowChunkBuffer[workflowChunkIndex++];
          workflowChunks.push(workflowChunk);
          
          log.info("🎯 Workflow chunk generated and being yielded", {
            sessionId: state.sessionId,
            phase: workflowChunk.phase,
            progress: workflowChunk.progress,
            component: workflowChunk.component
          });
          
          // Update workflow spec progressively  
          if (workflowChunk.phase !== 'complete') {
            workflowSpec = workflowChunk.partialSpec;
          }
          
          // Yield workflow chunk as separate message with workflowChunk field
          yield {
            delta: '', // No text delta for workflow chunks
            content: accumulatedContent,
            finished: false,
            state: {
              finalResponse: accumulatedContent,
              action,
              currentStep: workflowChunk.phase === 'complete' ? "workflow_complete" : "generating_workflow",
              streamComplete: false,
              workflowSpec,
              workflowDrafts: workflowComplete ? updatedWorkflowDrafts : state.workflowDrafts,
              workflowChunk: workflowChunk, // Include the chunk in state for streaming wrapper
            }
          };
          
          if (workflowChunk.phase === 'complete') {
            log.info("✅ Workflow generation completed", {
              sessionId: state.sessionId,
              workflowName: workflowSpec.name,
              chunksStreamed: workflowChunks.length,
              tokenCount
            });
          }
        }
        
        // Always yield text chunk
        yield {
          delta,
          content: accumulatedContent,
          finished: false,
          state: {
            finalResponse: accumulatedContent,
            action,
            currentStep: workflowGenerationStarted && !workflowComplete ? "generating_workflow" : "generating_response",
            streamComplete: false,
            workflowSpec,
            workflowDrafts: workflowComplete ? updatedWorkflowDrafts : state.workflowDrafts,
          }
        };
      }
    }
    
    // Process any remaining workflow chunks after text streaming completes
    while (workflowChunkIndex < workflowChunkBuffer.length) {
      const workflowChunk = workflowChunkBuffer[workflowChunkIndex++];
      workflowChunks.push(workflowChunk);
      
      log.info("🎯 Final workflow chunk being yielded", {
        sessionId: state.sessionId,
        phase: workflowChunk.phase,
        progress: workflowChunk.progress,
        component: workflowChunk.component
      });
      
      // Update workflow spec progressively  
      if (workflowChunk.phase !== 'complete') {
        workflowSpec = workflowChunk.partialSpec;
      }
      
      // Yield workflow chunk
      yield {
        delta: '',
        content: accumulatedContent,
        finished: false,
        state: {
          finalResponse: accumulatedContent,
          action,
          currentStep: workflowChunk.phase === 'complete' ? "workflow_complete" : "generating_workflow",
          streamComplete: false,
          workflowSpec,
          workflowDrafts: workflowComplete ? updatedWorkflowDrafts : state.workflowDrafts,
          workflowChunk: workflowChunk,
        }
      };
      
      if (workflowChunk.phase === 'complete') {
        log.info("✅ Final workflow generation completed", {
          sessionId: state.sessionId,
          workflowName: workflowSpec.name,
          chunksStreamed: workflowChunks.length,
          tokenCount
        });
      }
    }

    // Add workflow summary to final content if completed
    if (workflowComplete && workflowSpec) {
      const draftNumber = updatedWorkflowDrafts.length;
      const isRefinement = workflowChunks.some(c => c.phase === 'metadata' && c.data.version !== '1.0.0');
      
      let draftMessage = `\n\n**🎯 ${isRefinement ? 'Refined' : 'New'} Workflow Draft #${draftNumber}:**\n`;
      draftMessage += `- Name: ${workflowSpec.name}\n`;
      draftMessage += `- States: ${workflowSpec.states?.length || 0} workflow states\n`;
      draftMessage += `- Functions: ${workflowSpec.functions?.length || 0} API integrations\n`;
      draftMessage += `- Version: ${workflowSpec.version}`;
      
      accumulatedContent += draftMessage;
    }

    // Final completion chunk
    yield {
      delta: "",
      content: accumulatedContent,
      finished: true,
      state: {
        finalResponse: accumulatedContent,
        action,
        currentStep: determineNextStep({ 
          primary_intent: state.intent || "unknown",
          confidence: state.confidence,
          workflow_related: state.intent?.includes('workflow') || false 
        }),
        progress: updateProgress(action === 'create_workflow' ? 'generating_workflow' : 'generating_response', state.progress),
        streamComplete: true,
        workflowSpec,
        workflowDrafts: updatedWorkflowDrafts,
      }
    };

    log.info("✅ Token-level streaming completed", {
      sessionId: state.sessionId,
      tokensStreamed: tokenCount,
      finalLength: accumulatedContent.length,
      action
    });

  } catch (error) {
    log.error("❌ Streaming response generation failed", { 
      sessionId: state.sessionId, 
      intent: state.intent,
      error: error instanceof Error ? error.message : String(error) 
    });

    // Yield error response
    yield {
      delta: "",
      content: "I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question?",
      finished: true,
      state: {
        errorCount: state.errorCount + 1,
        currentStep: "error_handling",
        finalResponse: "I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question?",
        action: "error",
        streamComplete: true,
      }
    };
  }
}

/**
 * Node: Generate Contextual Response
 * Main node that generates streaming responses based on intent and context
 */
export const generateResponseNode = traceable(async function generateResponseNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  log.info("🤖 Generating contextual response", { 
    sessionId: state.sessionId,
    intent: state.intent,
    step: state.currentStep,
    confidence: state.confidence,
    streaming: state.streaming,
    messageCount: state.messages.length
  });

  try {
    const llm = getLLMInstance();
    
    // Build context-aware system prompt
    const systemPrompt = buildSystemPrompt(state);
    
    // Get the latest user message for context
    const userMessage = state.messages.filter(m => getMessageType(m) === "human").slice(-1)[0];
    if (!userMessage) {
      throw new Error("No user message found");
    }

    // Build conversation history
    const conversationMessages = [
      new SystemMessage(systemPrompt),
      ...state.messages.slice(-5), // Keep last 5 messages for context
    ];

    // Determine action based on intent
    const action = determineActionFromIntent(state.intent || "unknown");
    
    // Generate response - handle both streaming and non-streaming modes
    let finalResponse: string;
    
    if (state.streaming) {
      log.info("🌊 Starting streaming response generation", { 
        sessionId: state.sessionId,
        intent: state.intent
      });
      
      // For streaming mode, we'll accumulate the response and store it in state
      // The actual token-level streaming will be handled by the workflow's streaming method
      finalResponse = await streamResponseGeneration(llm, conversationMessages, state);
    } else {
      const response = await llm.invoke(conversationMessages, {
        timeout: 30000,
      });
      
      finalResponse = response.content?.toString() || "";
    }

    // Proactively generate workflow specifications when enough information is available
    let workflowSpec: any = undefined;
    let updatedWorkflowDrafts = state.workflowDrafts || [];
    
    // Make workflow generation more proactive - detect workflow patterns regardless of intent
    const userMessageText = userMessage.content.toString();
    
    // Check if this is a refinement request
    const isRefinementRequest = detectRefinementIntent(userMessageText, state) || 
                               state.metadata?.conversationStep === 'refinement';
    
    // More aggressive workflow generation - generate on any workflow-related content
    const hasWorkflowType = state.entities.workflow_type || 
                            userMessageText.match(/(e-commerce|order|customer|payment|inventory|shipping|email|notification|process|automat|workflow|business|stripe|fedex|sendgrid|slack|rollback|error)/i);
    const hasActionableContent = userMessageText.match(/(validate|check|send|process|handle|retry|error|add|include|create|generate|build|automat)/i) ||
                                 userMessageText.length > 30 || // Long messages likely have requirements
                                 Object.keys(state.requirements).length > 0;
    
    // Generate workflow if we have ANY workflow indicators and actionable content, or if it's a refinement request
    if ((hasWorkflowType && hasActionableContent) || isRefinementRequest) {
      log.info("🎯 Proactively generating workflow specification", {
          sessionId: state.sessionId,
          workflowType: state.entities.workflow_type,
          requirementCount: Object.keys(state.requirements).length,
          messageLength: userMessageText.length,
          existingDrafts: updatedWorkflowDrafts.length
        });
        
        try {
          // Check if we have a currentWorkflow from the frontend (passed via metadata)
          const currentWorkflowFromFrontend = state.metadata?.currentWorkflow;
          
          // Get the latest workflow spec - prefer the one from frontend if in refinement mode
          const latestDraft = updatedWorkflowDrafts.length > 0 ? 
            updatedWorkflowDrafts[updatedWorkflowDrafts.length - 1] : null;
          
          // Use currentWorkflow from frontend if provided and in refinement mode
          const previousSpec = (isRefinementRequest && currentWorkflowFromFrontend) ? 
            currentWorkflowFromFrontend : 
            latestDraft?.specification;
          
          if (isRefinementRequest && currentWorkflowFromFrontend) {
            log.info("📝 Using current workflow from frontend for refinement", {
              sessionId: state.sessionId,
              workflowId: currentWorkflowFromFrontend.id,
              workflowName: currentWorkflowFromFrontend.name,
              stateCount: currentWorkflowFromFrontend.states?.length || 0
            });
          }
          
          // Generate or refine Serverless Workflow 1.0.0 specification
          const workflowResult = await generateServerlessWorkflowSpec(
            state, 
            userMessageText, 
            llm,
            previousSpec
          );
          
          workflowSpec = workflowResult.spec;
          
          // Add to drafts history with change tracking
          updatedWorkflowDrafts.push({
            version: updatedWorkflowDrafts.length + 1,
            generatedAt: new Date().toISOString(),
            triggerMessage: userMessageText.substring(0, 100),
            specification: workflowSpec,
            changes: workflowResult.changes,
            refinementNotes: workflowResult.refinementNotes
          });
          
          // Enhance response to mention the workflow draft
          const draftNumber = updatedWorkflowDrafts.length;
          const isRefinement = !!previousSpec;
          
          let draftMessage = `I've ${isRefinement ? 'refined' : 'created'} workflow draft #${draftNumber} based on your ${isRefinement ? 'latest' : ''} requirements. ${finalResponse}\n\n`;
          draftMessage += `**🎯 ${isRefinement ? 'Refined' : 'New'} Workflow Draft #${draftNumber}:**\n`;
          draftMessage += `- Name: ${workflowSpec.name}\n`;
          draftMessage += `- States: ${workflowSpec.states?.length || 0} workflow states\n`;
          draftMessage += `- Functions: ${workflowSpec.functions?.length || 0} API integrations\n`;
          draftMessage += `- Version: ${workflowSpec.version}\n\n`;
          
          if (isRefinement) {
            draftMessage += `This draft builds on draft #${draftNumber - 1} and incorporates your new requirements.\n`;
            
            if (workflowResult.changes && workflowResult.changes.length > 0) {
              draftMessage += `\n**Changes in this version:**\n`;
              workflowResult.changes.forEach(change => {
                draftMessage += `- ${change}\n`;
              });
            }
          } else {
            draftMessage += `This is the initial draft based on your requirements.\n`;
          }
          
          draftMessage += `\nI can continue refining it as we add more details.`;
          
          finalResponse = draftMessage;
          
          log.info("✅ Proactive workflow specification generated", {
            sessionId: state.sessionId,
            workflowName: workflowSpec.name,
            stateCount: workflowSpec.states?.length || 0,
            draftNumber: draftNumber,
            isRefinement,
            changesCount: workflowResult.changes?.length || 0
          });
        } catch (error) {
          log.warn("⚠️ Proactive workflow generation failed, continuing with regular response", {
            sessionId: state.sessionId,
            error: error.message
          });
        }
      }
      
      // Add workflow-specific context
      if (userMessageText.toLowerCase().includes('automation') || 
          userMessageText.toLowerCase().includes('workflow') ||
          userMessageText.toLowerCase().includes('process')) {
        
        // Ensure the response acknowledges the specific workflow requirements
        if (!finalResponse.includes('workflow') && !finalResponse.includes('automation')) {
          finalResponse = `I understand you're interested in creating a workflow automation. ${finalResponse}`;
        }
      }
    
    log.info("✅ Contextual response generated", {
      sessionId: state.sessionId,
      intent: state.intent,
      action,
      responseLength: finalResponse.length,
      streaming: state.streaming,
      confidence: state.confidence
    });

    return {
      finalResponse,
      action,
      currentStep: determineNextStep({ 
        primary_intent: state.intent || "unknown",
        confidence: state.confidence,
        workflow_related: state.intent?.includes('workflow') || false 
      }),
      progress: updateProgress(action === 'create_workflow' ? 'generating_workflow' : 'generating_response', state.progress),
      streamComplete: true, // Mark as complete for the state manager
      workflowSpec, // Include generated workflow specification
      workflowDrafts: updatedWorkflowDrafts, // Include updated drafts history
    };
  } catch (error) {
    log.error("❌ Response generation failed", { 
      sessionId: state.sessionId, 
      intent: state.intent,
      error: error instanceof Error ? error.message : String(error) 
    });

    return {
      errorCount: state.errorCount + 1,
      currentStep: "error_handling",
      finalResponse: "I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question?",
      action: "error",
      streamComplete: true,
    };
  }
}, {
  name: "generate_response_node",
  run_type: "chain",
  tags: ["response", "generation"],
})

/**
 * Node: Gather Requirements
 * Specialized node for workflow requirement gathering
 */
export const gatherRequirementsNode = traceable(async function gatherRequirementsNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  log.info("📋 Gathering requirements", { 
    sessionId: state.sessionId,
    existingRequirements: Object.keys(state.requirements).length 
  });

  try {
    const llm = getLLMInstance();
    
    const systemPrompt = new SystemMessage(`You are a workflow requirements analyst. 
    
Based on the conversation, extract and structure workflow requirements. Respond with JSON:
{
  "requirements": {
    "workflow_type": string,
    "frequency": string,
    "data_sources": array,
    "steps": array,
    "conditions": array
  },
  "completeness_score": number, // 0.0 to 1.0
  "missing_info": array,
  "next_question": string
}`);

    const messages = [
      systemPrompt,
      ...state.messages.slice(-3), // Last 3 messages for context
    ];

    const response = await llm.invoke(messages);
    
    let requirementsResult;
    try {
      const cleanContent = response.content.toString().replace(/```json|```/g, '').trim();
      requirementsResult = JSON.parse(cleanContent);
    } catch (parseError) {
      log.warn("Failed to parse requirements JSON", { error: parseError });
      requirementsResult = {
        requirements: state.requirements,
        completeness_score: 0.3,
        missing_info: ["workflow_type", "frequency"],
        next_question: "Can you provide more details about what this workflow should accomplish?"
      };
    }

    const updatedRequirements = {
      ...state.requirements,
      ...requirementsResult.requirements
    };

    // Determine if we have enough requirements
    const shouldMoveToGeneration = requirementsResult.completeness_score > 0.7;
    
    log.info("✅ Requirements processed", {
      sessionId: state.sessionId,
      completeness: requirementsResult.completeness_score,
      shouldProceed: shouldMoveToGeneration
    });

    return {
      requirements: updatedRequirements,
      currentStep: shouldMoveToGeneration ? "generating_workflow" : "gathering_requirements",
      finalResponse: shouldMoveToGeneration 
        ? "Great! I have enough information to create your workflow. Let me generate a specification for you."
        : requirementsResult.next_question,
      action: shouldMoveToGeneration ? "create_workflow" : "gather_requirements",
      progress: updateProgress("gathering_requirements", state.progress),
    };
  } catch (error) {
    log.error("❌ Requirements gathering failed", { 
      sessionId: state.sessionId, 
      error: error instanceof Error ? error.message : String(error) 
    });

    return {
      errorCount: state.errorCount + 1,
      currentStep: "error_handling",
      finalResponse: "I'm having trouble processing your requirements. Could you provide more specific details about your workflow needs?",
      action: "gather_requirements",
    };
  }
}, {
  name: "gather_requirements_node",
  run_type: "chain",
  tags: ["requirements", "gathering"],
})

/**
 * Node: Generate Workflow Specification
 * Creates detailed workflow specifications
 */
export const generateWorkflowNode = traceable(async function generateWorkflowNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  log.info("⚙️ Generating workflow specification", { 
    sessionId: state.sessionId,
    requirementCount: Object.keys(state.requirements).length 
  });

  try {
    const llm = getLLMInstance();
    
    const systemPrompt = new SystemMessage(`You are a workflow architect. Create a detailed Serverless Workflow 1.0.0 specification.

Based on the requirements, generate a complete workflow specification with:
- Clear step definitions
- Proper transitions
- Error handling
- Data transformations
- Integration points

Respond with a detailed explanation of the workflow design and its components.`);

    const requirementsPrompt = new HumanMessage(
      `Create a workflow specification for these requirements:\n${JSON.stringify(state.requirements, null, 2)}`
    );

    const messages = [systemPrompt, requirementsPrompt];
    const response = await llm.invoke(messages);

    // Generate basic workflow spec structure
    const workflowSpec = {
      name: state.requirements.workflow_type || "Generated Workflow",
      version: "1.0.0",
      description: response.content.toString().substring(0, 500),
      steps: [
        {
          id: "start",
          name: "Start Process",
          type: "trigger",
          description: "Workflow initiation point",
        },
        {
          id: "process",
          name: "Main Processing",
          type: "processing",
          description: "Core workflow logic based on requirements",
        },
        {
          id: "complete",
          name: "Complete Process", 
          type: "completion",
          description: "Finalize workflow execution",
        },
      ],
      requirements: state.requirements,
      generatedAt: new Date().toISOString(),
    };

    log.info("✅ Workflow specification generated", {
      sessionId: state.sessionId,
      workflowName: workflowSpec.name,
      stepCount: workflowSpec.steps.length
    });

    return {
      workflowSpec,
      currentStep: "reviewing_workflow",
      finalResponse: `I've created a detailed workflow specification for your ${state.requirements.workflow_type || 'process'}. ${response.content.toString()}`,
      action: "create_workflow",
      progress: updateProgress("creating_workflow", state.progress),
    };
  } catch (error) {
    log.error("❌ Workflow generation failed", { 
      sessionId: state.sessionId, 
      error: error instanceof Error ? error.message : String(error) 
    });

    return {
      errorCount: state.errorCount + 1,
      currentStep: "error_handling",
      finalResponse: "I encountered an issue while creating your workflow specification. Let me try a different approach.",
      action: "create_workflow",
    };
  }
}, {
  name: "generate_workflow_node",
  run_type: "chain",
  tags: ["workflow", "generation"],
})

/**
 * Node: Error Handling
 * Handles errors and provides recovery options
 */
export const errorHandlingNode = traceable(async function errorHandlingNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  log.info("🔧 Handling error state", { 
    sessionId: state.sessionId,
    errorCount: state.errorCount 
  });

  if (state.errorCount > 3) {
    return {
      currentStep: "conversation_end",
      finalResponse: "I'm experiencing persistent issues. Please try starting a new conversation or contact support if the problem continues.",
      action: "error",
      streamComplete: true,
    };
  }

  return {
    currentStep: "analyzing_intent",
    errorCount: 0, // Reset error count for retry
    finalResponse: "I encountered an issue, but let me try to help you again. Could you please rephrase your request?",
    action: "retry",
    streamComplete: true,
  };
}, {
  name: "error_handling_node",
  run_type: "chain",
  tags: ["error", "recovery"],
})

/**
 * Stream response generation for real-time token streaming
 * Uses direct streaming instead of invoke for token-level streaming
 */
async function streamResponseGeneration(
  llm: any,
  messages: any[],
  state: ConversationState
): Promise<string> {
  try {
    // Use streaming instead of invoke for token-level streaming
    let accumulatedContent = '';
    
    // Use LangChain's streaming capability 
    const stream = await llm.stream(messages, {
      timeout: 30000,
    });
    
    for await (const chunk of stream) {
      const content = chunk.content || '';
      if (content) {
        accumulatedContent += content;
      }
    }
    
    return accumulatedContent;
  } catch (error) {
    log.error("❌ Streaming response generation failed", {
      sessionId: state.sessionId,
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}


/**
 * Generate Serverless Workflow 1.0.0 Specification
 * Creates or refines a Serverless Workflow spec based on conversation context
 */
async function generateServerlessWorkflowSpec(
  state: ConversationState,
  userMessage: string,
  llm: any,
  previousSpec?: Record<string, any>
): Promise<{ spec: any; changes?: string[]; refinementNotes?: string }> {
  // Check if we have a previous specification to refine
  const isRefinement = !!previousSpec;
  
  const systemPrompt = new SystemMessage(`You are a Serverless Workflow 1.0.0 specification expert. 

${isRefinement ? 
`REFINEMENT MODE: You are MODIFYING an existing workflow specification based on new requirements.

CRITICAL: You MUST maintain the SAME workflow, not create a new one!

EXISTING WORKFLOW SPECIFICATION:
${JSON.stringify(previousSpec, null, 2)}

IMPORTANT REFINEMENT RULES:
1. KEEP THE SAME workflow id: "${previousSpec.id}"
2. KEEP THE SAME base workflow name: "${previousSpec.name}" (you may append clarifications)
3. PRESERVE all existing states and functions unless explicitly asked to remove them
4. ADD new states, functions, or error handling based on the new requirements
5. INTEGRATE the new requirements INTO the existing workflow - don't replace it
6. The workflow should be a COMBINATION of old + new functionality
7. Increment the version (e.g., 1.0.0 -> 1.1.0)

The user's new request: "${userMessage}"

Based on this request, ENHANCE the existing workflow by:
- Adding new states for new functionality mentioned
- Adding new functions for new integrations mentioned
- Modifying existing states ONLY if they need to connect to new functionality
- Ensuring the workflow handles BOTH the original purpose AND the new requirements

Example: If the workflow processes tickets and user asks for "routing", ADD routing states but KEEP ticket processing.

After the JSON, provide a CHANGES section listing what was modified.` :
`CREATE MODE: Create a new Serverless Workflow specification from scratch.

Create a valid Serverless Workflow specification in JSON format based on the user's requirements.`}

Key guidelines:
- Use proper Serverless Workflow 1.0.0 syntax
- Include states for each major step
- Define functions for external integrations
- Add error handling and compensation
- Use switch states for decision logic
- Include data filters and transformations

Requirements context:
- Workflow type: ${state.entities.workflow_type || 'process automation'}
- Current requirements: ${JSON.stringify(state.requirements, null, 2)}
- Previous drafts created: ${state.workflowDrafts?.length || 0}

Respond with:
1. Valid JSON for the Serverless Workflow specification
2. If refining, add "CHANGES:" section listing what was modified`);

  const userPrompt = new HumanMessage(
    isRefinement ? 
    `Enhance the existing "${previousSpec.name}" workflow by adding the following capabilities: "${userMessage}". Remember to KEEP all existing functionality and ADD the new requirements.` :
    `Create a Serverless Workflow 1.0.0 specification for: "${userMessage}"`
  );
  
  const response = await llm.invoke([systemPrompt, userPrompt], { timeout: 15000 });
  
  // Try to parse the JSON response and extract changes
  let workflowSpec;
  let changes: string[] = [];
  let refinementNotes = '';
  
  try {
    const responseContent = response.content.toString();
    
    // Extract changes section if present
    const changesMatch = responseContent.match(/CHANGES:([\s\S]*?)(?=\n\n|$)/);
    if (changesMatch) {
      const changesText = changesMatch[1].trim();
      changes = changesText.split('\n')
        .map(line => line.replace(/^[-*]\s*/, '').trim())
        .filter(line => line.length > 0);
      refinementNotes = `Refined based on: "${userMessage.substring(0, 100)}..."`;
    }
    
    // Extract JSON part
    const jsonMatch = responseContent.match(/```json([\s\S]*?)```/) || 
                      responseContent.match(/\{[\s\S]*\}/);
    
    if (jsonMatch) {
      const cleanContent = (jsonMatch[1] || jsonMatch[0])
        .replace(/```json|```/g, '')
        .trim();
      workflowSpec = JSON.parse(cleanContent);
      
      // If refining, ensure we maintain the same workflow identity
      if (isRefinement && previousSpec) {
        // Preserve the original ID if the LLM changed it
        if (workflowSpec.id !== previousSpec.id) {
          log.info("Preserving original workflow ID", {
            original: previousSpec.id,
            generated: workflowSpec.id
          });
          workflowSpec.id = previousSpec.id;
        }
        
        // Ensure version is incremented
        if (!workflowSpec.version || workflowSpec.version === previousSpec.version) {
          const versionParts = (previousSpec.version || '1.0.0').split('.');
          versionParts[1] = String(parseInt(versionParts[1]) + 1);
          workflowSpec.version = versionParts.join('.');
        }
      }
    } else {
      throw new Error("No JSON found in response");
    }
  } catch (parseError) {
    log.warn("Failed to parse workflow spec, using fallback", { 
      error: parseError,
      isRefinement,
      previousSpecExists: !!previousSpec
    });
    
    // Fallback to a basic workflow structure or enhanced previous spec
    const workflowName = state.entities.workflow_type || 
                         userMessage.match(/(e-commerce|order|customer|payment)/i)?.[0] + ' workflow' ||
                         'Generated Workflow';
    
    workflowSpec = {
      id: workflowName.toLowerCase().replace(/\s+/g, '-'),
      version: '1.0.0',
      specVersion: '0.8',
      name: workflowName,
      description: `Automated workflow for ${workflowName.toLowerCase()}`,
      start: 'ValidateInput',
      functions: [
        {
          name: 'processPayment',
          operation: 'specs/payment-api.yaml#processPayment',
          type: 'rest'
        },
        {
          name: 'checkInventory', 
          operation: 'specs/inventory-api.yaml#checkStock',
          type: 'rest'
        },
        {
          name: 'sendEmail',
          operation: 'specs/email-api.yaml#sendNotification',
          type: 'rest'
        }
      ],
      states: [
        {
          name: 'ValidateInput',
          type: 'operation',
          actions: [
            {
              name: 'validateOrder',
              functionRef: {
                refName: 'processPayment',
                arguments: {
                  orderId: '${ .orderId }',
                  amount: '${ .amount }'
                }
              }
            }
          ],
          transition: 'CheckInventory'
        },
        {
          name: 'CheckInventory',
          type: 'operation', 
          actions: [
            {
              name: 'checkStock',
              functionRef: {
                refName: 'checkInventory',
                arguments: {
                  items: '${ .items }'
                }
              }
            }
          ],
          transition: 'SendConfirmation'
        },
        {
          name: 'SendConfirmation',
          type: 'operation',
          actions: [
            {
              name: 'sendConfirmationEmail',
              functionRef: {
                refName: 'sendEmail',
                arguments: {
                  to: '${ .customerEmail }',
                  subject: 'Order Confirmation',
                  body: 'Your order has been processed successfully'
                }
              }
            }
          ],
          end: true
        }
      ]
    };
  }
  
  // Ensure the workflow has required fields
  if (!workflowSpec.id) {
    workflowSpec.id = (workflowSpec.name || 'workflow').toLowerCase().replace(/\s+/g, '-');
  }
  if (!workflowSpec.specVersion) {
    workflowSpec.specVersion = '0.8';
  }
  if (!workflowSpec.version) {
    workflowSpec.version = '1.0.0';
  }
  
  // If this is a refinement, increment the version
  if (isRefinement && previousSpec?.version) {
    const versionParts = previousSpec.version.split('.');
    const patch = parseInt(versionParts[2] || '0') + 1;
    workflowSpec.version = `${versionParts[0]}.${versionParts[1]}.${patch}`;
  }
  
  return {
    spec: workflowSpec,
    changes: changes.length > 0 ? changes : undefined,
    refinementNotes: refinementNotes || undefined
  };
}

/**
 * Helper function to get the latest workflow draft from state
 */
export function getLatestWorkflowDraft(state: ConversationState): {
  draft: ConversationState['workflowDrafts'][0] | null;
  version: number;
} {
  // Check both old and new state structures for compatibility
  const drafts = state.workflowDrafts || state.workflowManagement?.drafts;
  
  if (!drafts || drafts.length === 0) {
    return { draft: null, version: 0 };
  }
  
  const latestDraft = drafts[drafts.length - 1];
  return { draft: latestDraft, version: latestDraft.version };
}

/**
 * Helper function to detect if user is asking for workflow refinement
 */
export function detectRefinementIntent(message: string, state: ConversationState): boolean {
  const refinementKeywords = [
    'add', 'include', 'also', 'addition', 'additionally',
    'modify', 'change', 'update', 'enhance', 'improve',
    'extend', 'expand', 'more', 'another', 'extra',
    'forgot', 'missed', 'need', 'should also', 'don\'t forget',
    'make sure', 'ensure', 'handle', 'deal with',
    'what about', 'how about', 'consider', 'include error handling',
    'add retry', 'add rollback', 'add compensation'
  ];
  
  const lowerMessage = message.toLowerCase();
  const hasRefinementKeyword = refinementKeywords.some(keyword => lowerMessage.includes(keyword));
  // Fix: Check both old and new state structures for backward compatibility
  const hasExistingDrafts = (state.workflowDrafts && state.workflowDrafts.length > 0) || 
                            (state.workflowManagement?.drafts && state.workflowManagement.drafts.length > 0);
  
  return hasExistingDrafts && hasRefinementKeyword;
}

/**
 * Helper function to generate a workflow changelog
 */
export function generateWorkflowChangelog(drafts: ConversationState['workflowDrafts']): string {
  if (!drafts || drafts.length === 0) return '';
  
  let changelog = '## Workflow Evolution:\n\n';
  
  drafts.forEach((draft, index) => {
    changelog += `### Version ${draft.version} (Draft #${index + 1})\n`;
    changelog += `- Generated: ${new Date(draft.generatedAt).toLocaleString()}\n`;
    changelog += `- Trigger: "${draft.triggerMessage}"\n`;
    
    if (draft.changes && draft.changes.length > 0) {
      changelog += `- Changes:\n`;
      draft.changes.forEach(change => {
        changelog += `  - ${change}\n`;
      });
    }
    
    if (draft.refinementNotes) {
      changelog += `- Notes: ${draft.refinementNotes}\n`;
    }
    
    changelog += '\n';
  });
  
  return changelog;
}

/**
 * Helper Functions
 */
function buildSystemPrompt(state: ConversationState): string {
  // Extract user's original message and detected keywords for context
  const originalMessage = state.entities.originalMessage || '';
  const keywordsFound = state.entities.keywordsFound || [];
  const workflowType = state.entities.workflow_type || '';
  const requirementsEntities = state.entities.requirements || [];

  // Get workflow history context
  const workflowDraftCount = state.workflowDrafts?.length || 0;
  const latestDraft = getLatestWorkflowDraft(state);
  const hasExistingWorkflow = latestDraft.draft !== null;
  
  const basePrompt = `You are an expert AI workflow automation assistant with deep expertise in business process automation and Serverless Workflow 1.0.0 specification.

Your core mission is to help users create, modify, and understand workflow automations by:
1. ALWAYS acknowledging the specific details the user mentions in their request
2. Providing contextual, technical responses that directly address their needs
3. Using workflow automation terminology appropriately (triggers, actions, conditions, data flow, etc.)
4. Being conversational yet professional and knowledgeable
5. Offering concrete implementation suggestions
6. ${hasExistingWorkflow ? 'Building upon and refining existing workflow drafts rather than starting over' : 'Creating new workflow specifications from requirements'}

CURRENT CONVERSATION CONTEXT:
- User Intent: ${state.intent || 'analyzing'}
- Confidence Level: ${state.confidence}
- Step: ${state.currentStep}
- Keywords Detected: ${keywordsFound.length > 0 ? keywordsFound.join(', ') : 'none'}
- Workflow Type Mentioned: ${workflowType || 'none specified'}
- Requirements Count: ${requirementsEntities.length || 0}
- Workflow Drafts Created: ${workflowDraftCount}
- Current Version: ${latestDraft.version || 'none'}
${hasExistingWorkflow ? `- Latest Workflow: ${latestDraft.draft.specification.name} (v${latestDraft.draft.specification.version})` : ''}

IMPORTANT RESPONSE GUIDELINES:
- Reference specific details from the user's message when possible
- Never give generic template responses like "I can help you create a new workflow!"  
- Instead, acknowledge what they're asking for specifically
- If they mention automation, workflows, processes, etc., dive deep into technical implementation
- Provide actionable next steps and specific questions
- Use their terminology when responding`;

  // Context-specific prompts based on conversation state
  const contextPrompts = {
    'analyzing_intent': basePrompt + `

ANALYZING USER INTENT:
The user said: "${originalMessage}"

Your task: Provide a thoughtful response that acknowledges their specific request and explains what you understand about their automation needs. Ask clarifying questions to gather more technical requirements.`,

    'generating_response': basePrompt + `

GENERATING CONTEXTUAL RESPONSE:
Based on the analysis, provide specific guidance that directly addresses what the user is trying to accomplish. Reference their original message: "${originalMessage}"

Focus on:
- Acknowledging their specific workflow/automation request
- Explaining implementation approaches
- Asking targeted follow-up questions
- Providing technical insights about workflow design`,

    'gathering_requirements': basePrompt + `

REQUIREMENTS GATHERING MODE:
The user has expressed interest in workflow automation. Current requirements: ${JSON.stringify(state.requirements, null, 2)}

Your task: Ask specific, technical questions to gather complete workflow requirements. Reference their original request and build on what they've already shared.`,

    'generating_workflow': basePrompt + `

WORKFLOW GENERATION MODE:
Create a detailed Serverless Workflow 1.0.0 specification based on the gathered requirements. Explain each component clearly and how it addresses their specific needs.

Requirements to implement: ${JSON.stringify(state.requirements, null, 2)}`,

    'reviewing_workflow': basePrompt + `

WORKFLOW REVIEW MODE:
Present the generated workflow specification, explain each component, and gather feedback for refinement. Make sure to highlight how it addresses their original requirements.`
  };

  return contextPrompts[state.currentStep as keyof typeof contextPrompts] || basePrompt;
}

function determineNextStep(analysis: any): string {
  if (analysis.workflow_related && analysis.confidence > 0.7) {
    return "gathering_requirements";
  }
  if (analysis.primary_intent === "get_recommendations") {
    return "generating_recommendations";
  }
  return "generating_response";
}

function determineActionFromIntent(intent: string): string {
  const actionMap: Record<string, string> = {
    create_workflow: "create_workflow",
    modify_workflow: "modify_workflow",
    get_recommendations: "provide_recommendations",
    ask_question: "provide_guidance",
    request_help: "provide_guidance",
  };
  
  return actionMap[intent] || "continue_conversation";
}

function updateProgress(step: string, currentProgress: ConversationState['progress']): ConversationState['progress'] {
  const progressMap: Record<string, { percentage: number; phase: string; tasks: number }> = {
    analyzing_intent: { percentage: 10, phase: "analyzing", tasks: 4 },
    gathering_requirements: { percentage: 25, phase: "requirements", tasks: 3 },
    generating_response: { percentage: 50, phase: "generating", tasks: 2 },
    generating_workflow: { percentage: 70, phase: "creation", tasks: 2 },
    reviewing_workflow: { percentage: 85, phase: "review", tasks: 1 },
    completed: { percentage: 100, phase: "completed", tasks: 0 },
  };

  const stepInfo = progressMap[step] || { 
    percentage: currentProgress.completionPercentage, 
    phase: currentProgress.currentPhase, 
    tasks: currentProgress.remainingTasks 
  };

  return {
    completionPercentage: stepInfo.percentage,
    currentPhase: stepInfo.phase,
    remainingTasks: stepInfo.tasks,
  };
}