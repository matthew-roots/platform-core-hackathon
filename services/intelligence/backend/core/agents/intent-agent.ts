/**
 * Intent Agent
 * 
 * Specialized agent for natural language understanding, intent classification,
 * and entity extraction with streaming support
 */

import { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage, HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import log from "encore.dev/log";
import { EnhancedState, EnhancedState as ConversationState } from "../state/enhanced-state";
import { getLLMConfig } from "../../config/llm.config";
import { traceable } from "langsmith/traceable";
import { knowledgeLoader } from "../../services/knowledge-loader.service";

/**
 * Intent classification result
 */
export interface IntentClassification {
  primaryIntent: string;
  confidence: number;
  secondaryIntents: Array<{
    intent: string;
    confidence: number;
  }>;
  workflowRelated: boolean;
  requiresClarification: boolean;
  suggestedClarifications: string[];
}

/**
 * Entity extraction result
 */
export interface ExtractedEntities {
  workflowType?: string;
  frequency?: string;
  tools: string[];
  requirements: string[];
  constraints: string[];
  dataTypes: string[];
  integrations: string[];
  userPreferences: Record<string, any>;
}

/**
 * Context building result
 */
export interface ContextBuilding {
  businessContext: string;
  technicalContext: string;
  userGoals: string[];
  successCriteria: string[];
  risks: string[];
  dependencies: string[];
}

/**
 * Get configured LLM instance for intent analysis
 */
function getIntentLLM(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: 0.2, // Lower temperature for more consistent intent classification
      maxTokens: 2000,
      streaming: true, // Enable streaming for progressive updates
      timeout: config.openai.timeout,
    };

    if (config.openai.apiType === 'azure' && config.openai.endpoint) {
      const instanceName = config.openai.endpoint
        .replace('https://', '')
        .replace('.openai.azure.com/', '')
        .replace('.openai.azure.com', '');
      
      return new AzureChatOpenAI({
        azureOpenAIApiKey: config.openai.apiKey,
        azureOpenAIApiInstanceName: instanceName,
        azureOpenAIApiDeploymentName: config.openai.deploymentName,
        azureOpenAIApiVersion: config.openai.apiVersion,
        ...llmConfig,
      });
    } else {
      return new ChatOpenAI({
        openAIApiKey: config.openai.apiKey,
        ...llmConfig,
      });
    }
  } else if (config.anthropic.apiKey) {
    return new ChatAnthropic({
      model: config.anthropic.model,
      anthropicApiKey: config.anthropic.apiKey,
      temperature: 0.2,
      maxTokens: 2000,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured");
  }
}

/**
 * Intent Agent class
 */
export class IntentAgent {
  private llm: ChatOpenAI | ChatAnthropic;
  
  constructor() {
    this.llm = getIntentLLM();
  }
  
  /**
   * Process intent analysis node
   */
  async processIntent(
    state: EnhancedState,
    config?: RunnableConfig
  ): Promise<Partial<EnhancedState>> {
    const startTime = Date.now();
    
    log.info("🧠 Intent Agent: Analyzing user intent", {
      sessionId: state.sessionMetadata.sessionId,
      messageCount: state.messages.length,
      streamingEnabled: state.streaming.enabled,
    });
    
    try {
      // Get the latest user message
      const userMessage = this.getLatestUserMessage(state);
      if (!userMessage) {
        throw new Error("No user message found for intent analysis");
      }
      
      // Perform parallel analysis tasks
      const [classification, entities, context] = await Promise.all([
        this.classifyIntent(userMessage, state),
        this.extractEntities(userMessage, state),
        this.buildContext(userMessage, state),
      ]);
      
      // Determine if clarification is needed
      const ambiguities = this.identifyAmbiguities(classification, entities);
      
      // Update state with intent analysis results
      const updates: Partial<EnhancedState> = {
        understanding: {
          intent: classification.primaryIntent,
          confidence: classification.confidence,
          entities: {
            ...state.understanding.entities,
            ...entities,
            secondaryIntents: classification.secondaryIntents,
          },
          requirements: {
            ...state.understanding.requirements,
            ...context,
          },
          ambiguities,
          clarificationNeeded: classification.requiresClarification || ambiguities.length > 0,
          contextualHistory: [
            ...state.understanding.contextualHistory,
            {
              timestamp: new Date().toISOString(),
              intent: classification.primaryIntent,
              confidence: classification.confidence,
            },
          ],
        },
        coordination: {
          ...state.coordination,
          agentProgress: {
            ...state.coordination.agentProgress,
            intent: {
              status: "completed",
              startTime: new Date(startTime).toISOString(),
              endTime: new Date().toISOString(),
              progress: 100,
              output: {
                classification,
                entities,
                context,
              },
            },
          },
        },
        metrics: {
          ...state.metrics,
          latencies: {
            ...state.metrics.latencies,
            intent: [...(state.metrics.latencies.intent || []), Date.now() - startTime],
          },
        },
      };
      
      // Handle streaming if enabled
      if (state.streaming.enabled) {
        await this.streamIntentAnalysis(classification, entities, context, state);
      }
      
      // Generate response message
      const responseMessage = this.generateIntentResponse(classification, entities, ambiguities);
      updates.messages = [...state.messages, new AIMessage(responseMessage)];
      
      return updates;
    } catch (error) {
      log.error("Intent Agent error", { error });
      
      return {
        errorRecovery: {
          ...state.errorRecovery,
          errors: [
            ...state.errorRecovery.errors,
            {
              timestamp: new Date().toISOString(),
              agent: "intent",
              error: error instanceof Error ? error.message : String(error),
              stack: error instanceof Error ? error.stack : undefined,
              recovered: false,
            },
          ],
        },
      };
    }
  }
  
  /**
   * Classify user intent
   */
  private async classifyIntent(
    userMessage: string,
    state: EnhancedState
  ): Promise<IntentClassification> {
    // Load knowledge for better intent understanding
    await knowledgeLoader.loadKnowledge();
    const relevantContext = knowledgeLoader.getRelevantContext(userMessage);
    
    const systemPrompt = new SystemMessage(`You are an expert at understanding user intent for workflow automation requests.
You have access to comprehensive knowledge about System Integrator (SI) workflow patterns and best practices.

RELEVANT KNOWLEDGE CONTEXT:
${relevantContext ? relevantContext.substring(0, 1000) + '...' : 'No specific context found'}

Analyze the user's message and classify their intent with high accuracy, using your knowledge of SI workflow patterns.

Possible primary intents:
- create_workflow: User wants to create a new workflow or automation
- modify_workflow: User wants to modify an existing workflow
- get_recommendations: User wants suggestions or best practices (especially SI patterns)
- ask_question: User has a question about workflows or the system
- request_help: User needs help or documentation (reference SI guide when relevant)
- deploy_workflow: User wants to deploy or activate a workflow
- debug_workflow: User needs help debugging or fixing a workflow
- general_conversation: General chat not related to workflows

Consider the message workflow-related if it mentions:
- Automation, workflow, process, tasks, steps
- Scheduling, triggers, events, conditions
- Data processing, integration, API, services
- Business processes, approvals, notifications

Respond with a JSON object:
{
  "primaryIntent": "string",
  "confidence": 0.0-1.0,
  "secondaryIntents": [{"intent": "string", "confidence": 0.0-1.0}],
  "workflowRelated": boolean,
  "requiresClarification": boolean,
  "suggestedClarifications": ["string"] // Questions to ask for clarity
}`);
    
    const response = await this.llm.invoke([
      systemPrompt,
      new HumanMessage(userMessage),
    ]);
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]) as IntentClassification;
      }
    } catch (error) {
      log.warn("Failed to parse intent classification, using defaults", { error });
    }
    
    // Default classification
    return {
      primaryIntent: "general_conversation",
      confidence: 0.5,
      secondaryIntents: [],
      workflowRelated: false,
      requiresClarification: true,
      suggestedClarifications: ["Could you tell me more about what you'd like to automate?"],
    };
  }
  
  /**
   * Extract entities from user message
   */
  private async extractEntities(
    userMessage: string,
    state: EnhancedState
  ): Promise<ExtractedEntities> {
    const systemPrompt = new SystemMessage(`You are an expert at extracting structured information from natural language.

Extract relevant entities from the user's message for workflow creation.

Look for:
- Workflow type (data processing, approval, notification, etc.)
- Frequency (daily, weekly, monthly, on-demand, triggered)
- Tools and services mentioned (Slack, email, database, API, etc.)
- Requirements and features needed
- Constraints (time, resources, security)
- Data types (JSON, CSV, XML, etc.)
- Integration points

Respond with a JSON object:
{
  "workflowType": "string or null",
  "frequency": "string or null",
  "tools": ["array", "of", "tools"],
  "requirements": ["array", "of", "requirements"],
  "constraints": ["array", "of", "constraints"],
  "dataTypes": ["array", "of", "data", "types"],
  "integrations": ["array", "of", "integrations"],
  "userPreferences": {"key": "value"}
}`);
    
    const response = await this.llm.invoke([
      systemPrompt,
      new HumanMessage(userMessage),
    ]);
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]) as ExtractedEntities;
      }
    } catch (error) {
      log.warn("Failed to parse entities, using defaults", { error });
    }
    
    // Default entities
    return {
      tools: [],
      requirements: [],
      constraints: [],
      dataTypes: [],
      integrations: [],
      userPreferences: {},
    };
  }
  
  /**
   * Build context from user message and conversation history
   */
  private async buildContext(
    userMessage: string,
    state: EnhancedState
  ): Promise<ContextBuilding> {
    // Get conversation history context
    const recentMessages = state.messages.slice(-5); // Last 5 messages for context
    const historyContext = recentMessages
      .map(m => `${m._getType?.() || 'unknown'}: ${m.content}`)
      .join('\n');
    
    const systemPrompt = new SystemMessage(`You are an expert at understanding business and technical context.

Analyze the user's message and conversation history to build comprehensive context.

Extract:
- Business context and objectives
- Technical requirements and constraints
- User goals and desired outcomes
- Success criteria for the solution
- Potential risks and challenges
- Dependencies on other systems or processes

Conversation history:
${historyContext}

Respond with a JSON object:
{
  "businessContext": "string",
  "technicalContext": "string",
  "userGoals": ["array", "of", "goals"],
  "successCriteria": ["array", "of", "criteria"],
  "risks": ["array", "of", "risks"],
  "dependencies": ["array", "of", "dependencies"]
}`);
    
    const response = await this.llm.invoke([
      systemPrompt,
      new HumanMessage(userMessage),
    ]);
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]) as ContextBuilding;
      }
    } catch (error) {
      log.warn("Failed to parse context, using defaults", { error });
    }
    
    // Default context
    return {
      businessContext: "General workflow automation",
      technicalContext: "Standard integration requirements",
      userGoals: ["Automate manual processes"],
      successCriteria: ["Successful workflow execution"],
      risks: [],
      dependencies: [],
    };
  }
  
  /**
   * Identify ambiguities in the extracted information
   */
  private identifyAmbiguities(
    classification: IntentClassification,
    entities: ExtractedEntities
  ): string[] {
    const ambiguities: string[] = [];
    
    // Check for low confidence
    if (classification.confidence < 0.7) {
      ambiguities.push("Intent confidence is low");
    }
    
    // Check for missing critical information
    if (classification.workflowRelated) {
      if (!entities.workflowType) {
        ambiguities.push("Workflow type not specified");
      }
      if (!entities.frequency) {
        ambiguities.push("Execution frequency not specified");
      }
      if (entities.tools.length === 0) {
        ambiguities.push("No tools or services mentioned");
      }
    }
    
    // Check for conflicting intents
    if (classification.secondaryIntents.length > 0 &&
        classification.secondaryIntents[0].confidence > 0.6) {
      ambiguities.push("Multiple possible intents detected");
    }
    
    return ambiguities;
  }
  
  /**
   * Stream intent analysis results
   */
  private async streamIntentAnalysis(
    classification: IntentClassification,
    entities: ExtractedEntities,
    context: ContextBuilding,
    state: EnhancedState
  ): Promise<void> {
    // Stream classification result
    await this.streamChunk({
      type: "intent_classification",
      data: classification,
      timestamp: new Date().toISOString(),
    }, state);
    
    // Stream entities
    await this.streamChunk({
      type: "entity_extraction",
      data: entities,
      timestamp: new Date().toISOString(),
    }, state);
    
    // Stream context
    await this.streamChunk({
      type: "context_building",
      data: context,
      timestamp: new Date().toISOString(),
    }, state);
  }
  
  /**
   * Stream a chunk of data
   */
  private async streamChunk(chunk: any, state: EnhancedState): Promise<void> {
    // In a real implementation, this would send to a streaming endpoint
    log.debug("Streaming intent chunk", {
      sessionId: state.sessionMetadata.sessionId,
      chunkType: chunk.type,
    });
  }
  
  /**
   * Generate response message based on intent analysis
   */
  private generateIntentResponse(
    classification: IntentClassification,
    entities: ExtractedEntities,
    ambiguities: string[]
  ): string {
    let response = "";
    
    // Get best practices for suggestions
    const bestPractices = knowledgeLoader.getBestPractices();
    const patterns = knowledgeLoader.getWorkflowPatterns();
    
    // High confidence workflow creation
    if (classification.primaryIntent === "create_workflow" && classification.confidence > 0.8) {
      response = `I understand you want to create a ${entities.workflowType || 'workflow'} that runs ${entities.frequency || 'on demand'}. `;
      
      if (entities.tools.length > 0) {
        response += `This will integrate with ${entities.tools.join(', ')}. `;
      }
      
      response += "Let me help you build this automation following SI best practices.\n\n";
      
      // Suggest relevant patterns if available
      const relevantPatterns = patterns.filter(p => 
        entities.workflowType && p.name.toLowerCase().includes(entities.workflowType.toLowerCase())
      );
      
      if (relevantPatterns.length > 0) {
        response += "Based on your requirements, I recommend using these workflow patterns:\n";
        relevantPatterns.forEach(pattern => {
          response += `• ${pattern.name}: ${pattern.description}\n`;
        });
        response += "\n";
      }
    }
    // Modification request
    else if (classification.primaryIntent === "modify_workflow") {
      response = "I see you want to modify an existing workflow. ";
      response += "I'll help you refine it while preserving all existing functionality and following SI best practices.\n\n";
    }
    // Get recommendations
    else if (classification.primaryIntent === "get_recommendations") {
      response = "I can provide recommendations based on SI workflow best practices:\n\n";
      
      // Add relevant best practices
      const relevantPractices = bestPractices.slice(0, 3);
      relevantPractices.forEach(practice => {
        response += `• ${practice}\n`;
      });
      response += "\nWould you like me to help you implement any of these patterns?\n";
    }
    // Need clarification
    else if (classification.requiresClarification || ambiguities.length > 0) {
      response = "I'd like to better understand your requirements. ";
      
      if (classification.suggestedClarifications.length > 0) {
        response += "\n\n" + classification.suggestedClarifications.join('\n');
      }
      
      // Suggest SI patterns as examples
      response += "\n\nFor reference, here are common SI workflow patterns I can help with:\n";
      patterns.slice(0, 3).forEach(pattern => {
        response += `• ${pattern.name}: ${pattern.description}\n`;
      });
    }
    // General response
    else {
      response = `I understand you're interested in ${classification.primaryIntent.replace(/_/g, ' ')}. `;
      response += "I have comprehensive knowledge about SI workflow patterns and can help you with:\n";
      response += "• Creating workflows with proper error handling and subflows\n";
      response += "• Implementing security best practices with vaults and credential steps\n";
      response += "• Organizing complex workflows with Try blocks and parallel processing\n\n";
      response += "How can I help you today?\n\n";
    }
    
    // Add entity summary if available
    if (entities.requirements.length > 0) {
      response += `Key requirements identified:\n`;
      entities.requirements.forEach(req => {
        response += `• ${req}\n`;
      });
    }
    
    return response;
  }
  
  /**
   * Get the latest user message from state
   */
  private getLatestUserMessage(state: EnhancedState): string | null {
    const userMessages = state.messages.filter(m => 
      m._getType?.() === "human" || (m as any).role === "user"
    );
    
    if (userMessages.length === 0) {
      return null;
    }
    
    return userMessages[userMessages.length - 1].content.toString();
  }
  
  /**
   * Calculate confidence score based on multiple factors
   */
  calculateConfidenceScore(
    classification: IntentClassification,
    entities: ExtractedEntities,
    state: EnhancedState
  ): number {
    let score = classification.confidence;
    
    // Boost confidence if entities align with intent
    if (classification.workflowRelated && entities.workflowType) {
      score += 0.1;
    }
    
    // Boost confidence if we have conversation history
    if (state.understanding.contextualHistory.length > 0) {
      const recentIntents = state.understanding.contextualHistory.slice(-3);
      const consistentIntent = recentIntents.every(h => h.intent === classification.primaryIntent);
      if (consistentIntent) {
        score += 0.15;
      }
    }
    
    // Reduce confidence if clarification is needed
    if (classification.requiresClarification) {
      score -= 0.2;
    }
    
    // Normalize to 0-1 range
    return Math.max(0, Math.min(1, score));
  }
}

/**
 * Intent Agent Node for LangGraph integration
 * 
 * This function wraps the IntentAgent class for use as a LangGraph node
 */
export const intentAgentNode = traceable(async function intentAgentNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  const agent = new IntentAgent();
  
  // Convert ConversationState to EnhancedState if needed
  // For now, we'll pass through the enhanced processing
  const enhancedState = state as any as EnhancedState;
  const result = await agent.processIntent(enhancedState, config);
  
  // Convert back to ConversationState partial
  return {
    messages: result.messages,
    intent: result.understanding?.intent,
    confidence: result.understanding?.confidence,
    entities: result.understanding?.entities,
    requirements: result.understanding?.requirements,
    errorCount: result.errorRecovery?.errors?.length || 0,
    lastError: result.errorRecovery?.errors?.[0]?.error,
    activeAgents: [...(state.activeAgents || []), "intent"],
    agentResults: {
      ...state.agentResults,
      intent: {
        classification: result.understanding,
        timestamp: new Date().toISOString(),
      },
    },
  };
}, {
  name: "intent_agent_node",
  run_type: "agent",
  tags: ["intent", "analysis"],
})