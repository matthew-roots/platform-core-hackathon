/**
 * Workflow Agent
 * 
 * Specialized agent for generating Serverless Workflow 1.0.0 specifications
 * with progressive chunk generation and pattern matching from knowledge base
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
 * Workflow generation chunk for progressive streaming
 */
export interface WorkflowChunk {
  chunkId: string;
  chunkType: "metadata" | "states" | "functions" | "events" | "errors" | "complete";
  content: any;
  progress: number;
  timestamp: string;
}

/**
 * Workflow pattern from knowledge base
 */
export interface WorkflowPattern {
  patternId: string;
  name: string;
  description: string;
  category: string;
  specification: Record<string, any>;
  applicability: number; // 0-1 score for how well it matches requirements
  requiredCapabilities: string[];
}

/**
 * Workflow generation result
 */
export interface WorkflowGenerationResult {
  specification: Record<string, any>;
  chunks: WorkflowChunk[];
  patternsUsed: string[];
  generationTime: number;
  validationStatus: {
    isValid: boolean;
    errors: string[];
    warnings: string[];
  };
}

/**
 * Get configured LLM instance for workflow generation
 */
function getWorkflowLLM(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: 0.4, // Slightly higher for creative generation
      maxTokens: 4000, // More tokens for complex workflows
      streaming: true,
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
      temperature: 0.4,
      maxTokens: 4000,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured");
  }
}

/**
 * Workflow Agent class
 */
export class WorkflowAgent {
  private llm: ChatOpenAI | ChatAnthropic;
  private knowledgePatterns: WorkflowPattern[] = [];
  private knowledgeLoaded: Promise<void>;
  
  constructor() {
    this.llm = getWorkflowLLM();
    this.knowledgeLoaded = this.loadKnowledgePatterns();
  }
  
  /**
   * Load workflow patterns from knowledge base
   */
  private async loadKnowledgePatterns() {
    // Load knowledge from the knowledge loader service
    await knowledgeLoader.loadKnowledge();
    
    // Get patterns from the knowledge loader
    const loadedPatterns = knowledgeLoader.getWorkflowPatterns();
    
    // Combine with existing hardcoded patterns (as fallback)
    const fallbackPatterns = [
      {
        patternId: "data-processing-batch",
        name: "Batch Data Processing",
        description: "Process data in batches with error handling",
        category: "data",
        specification: {
          states: [
            {
              name: "ValidateInput",
              type: "operation",
              actionMode: "sequential",
              actions: [{ functionRef: "validateData" }],
            },
            {
              name: "ProcessBatch",
              type: "foreach",
              inputCollection: "${ .data.items }",
              iterationParam: "item",
              actions: [{ functionRef: "processItem" }],
            },
          ],
        },
        applicability: 0,
        requiredCapabilities: ["data validation", "batch processing"],
      },
      {
        patternId: "approval-workflow",
        name: "Approval Workflow",
        description: "Multi-level approval process with notifications",
        category: "approval",
        specification: {
          states: [
            {
              name: "RequestApproval",
              type: "callback",
              action: { functionRef: "sendApprovalRequest" },
              eventRef: "approvalResponse",
            },
            {
              name: "CheckApproval",
              type: "switch",
              dataConditions: [
                {
                  condition: "${ .approval.status == 'approved' }",
                  transition: "ExecuteAction",
                },
                {
                  condition: "${ .approval.status == 'rejected' }",
                  transition: "NotifyRejection",
                },
              ],
            },
          ],
        },
        applicability: 0,
        requiredCapabilities: ["approval", "notification", "callback"],
      },
      {
        patternId: "scheduled-task",
        name: "Scheduled Task",
        description: "Execute tasks on a schedule with retry logic",
        category: "scheduling",
        specification: {
          events: [
            {
              name: "scheduleTrigger",
              type: "time.schedule",
              schedule: {
                cron: "0 0 * * *", // Daily at midnight
              },
            },
          ],
          states: [
            {
              name: "ExecuteTask",
              type: "operation",
              actionMode: "sequential",
              actions: [{ functionRef: "executeScheduledTask" }],
              onErrors: [
                {
                  errorRef: "TaskError",
                  transition: "RetryTask",
                },
              ],
            },
          ],
        },
        applicability: 0,
        requiredCapabilities: ["scheduling", "retry", "error handling"],
      },
    ];
    
    // Merge loaded patterns with fallback patterns
    this.knowledgePatterns = [...loadedPatterns, ...fallbackPatterns];
    
    log.info("📚 Loaded workflow patterns", {
      loadedCount: loadedPatterns.length,
      fallbackCount: fallbackPatterns.length,
      totalCount: this.knowledgePatterns.length
    });
  }
  
  /**
   * Process workflow generation node
   */
  async processWorkflow(
    state: EnhancedState,
    config?: RunnableConfig
  ): Promise<Partial<EnhancedState>> {
    const startTime = Date.now();
    
    // Ensure knowledge is loaded
    await this.knowledgeLoaded;
    
    log.info("⚙️ Workflow Agent: Generating workflow specification", {
      sessionId: state.sessionMetadata.sessionId,
      intent: state.understanding.intent,
      streamingEnabled: state.streaming.enabled,
    });
    
    try {
      // Match patterns from knowledge base
      const matchedPatterns = await this.matchPatterns(state);
      
      // Generate workflow specification progressively
      const generationResult = await this.generateWorkflow(state, matchedPatterns);
      
      // Validate the generated workflow
      const validationResult = await this.validateWorkflow(generationResult.specification);
      generationResult.validationStatus = validationResult;
      
      // Create workflow draft
      const draft = {
        version: state.workflow.currentVersion + 1,
        generatedAt: new Date().toISOString(),
        triggerMessage: this.getLatestUserMessage(state) || "Initial workflow generation",
        specification: generationResult.specification,
        changes: this.identifyChanges(state.workflow.currentSpec, generationResult.specification),
        refinementNotes: `Generated using patterns: ${generationResult.patternsUsed.join(', ')}`,
        validationResults: validationResult,
      };
      
      // Update state with workflow generation results
      const updates: Partial<EnhancedState> = {
        workflow: {
          ...state.workflow,
          currentSpec: generationResult.specification,
          drafts: [...state.workflow.drafts, draft],
          currentVersion: draft.version,
          deploymentReady: validationResult.isValid && validationResult.errors.length === 0,
          validationStatus: validationResult,
        },
        coordination: {
          ...state.coordination,
          agentProgress: {
            ...state.coordination.agentProgress,
            workflow: {
              status: "completed",
              startTime: new Date(startTime).toISOString(),
              endTime: new Date().toISOString(),
              progress: 100,
              output: generationResult,
            },
          },
        },
        rag: {
          ...state.rag,
          patterns: matchedPatterns.map(p => ({
            patternId: p.patternId,
            name: p.name,
            description: p.description,
            applicability: p.applicability,
          })),
        },
        metrics: {
          ...state.metrics,
          latencies: {
            ...state.metrics.latencies,
            workflow: [...(state.metrics.latencies.workflow || []), Date.now() - startTime],
          },
        },
      };
      
      // Handle streaming if enabled
      if (state.streaming.enabled) {
        await this.streamWorkflowGeneration(generationResult, state);
      }
      
      // Generate response message
      const responseMessage = this.generateWorkflowResponse(generationResult, validationResult);
      updates.messages = [...state.messages, new AIMessage(responseMessage)];
      
      return updates;
    } catch (error) {
      log.error("Workflow Agent error", { error });
      
      return {
        errorRecovery: {
          ...state.errorRecovery,
          errors: [
            ...state.errorRecovery.errors,
            {
              timestamp: new Date().toISOString(),
              agent: "workflow",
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
   * Match patterns from knowledge base
   */
  private async matchPatterns(state: EnhancedState): Promise<WorkflowPattern[]> {
    const entities = state.understanding.entities;
    const requirements = state.understanding.requirements;
    
    // Score each pattern based on requirements
    const scoredPatterns = this.knowledgePatterns.map(pattern => {
      let score = 0;
      
      // Check category match
      if (entities.workflowType && pattern.category.includes(entities.workflowType)) {
        score += 0.3;
      }
      
      // Check capability match
      const requiredCapabilities = new Set([
        ...(entities.tools || []),
        ...(entities.integrations || []),
      ]);
      
      const matchedCapabilities = pattern.requiredCapabilities.filter(cap =>
        Array.from(requiredCapabilities).some(req => 
          req.toLowerCase().includes(cap.toLowerCase()) ||
          cap.toLowerCase().includes(req.toLowerCase())
        )
      );
      
      score += (matchedCapabilities.length / pattern.requiredCapabilities.length) * 0.4;
      
      // Check requirements match
      const requirementKeywords = Object.values(requirements).flat()
        .filter(r => typeof r === 'string')
        .join(' ').toLowerCase();
      
      if (requirementKeywords.includes(pattern.category) ||
          requirementKeywords.includes(pattern.name.toLowerCase())) {
        score += 0.3;
      }
      
      return {
        ...pattern,
        applicability: score,
      };
    });
    
    // Return top matching patterns (threshold 0.3)
    return scoredPatterns
      .filter(p => p.applicability > 0.3)
      .sort((a, b) => b.applicability - a.applicability)
      .slice(0, 3); // Top 3 patterns
  }
  
  /**
   * Generate workflow specification
   */
  private async generateWorkflow(
    state: EnhancedState,
    patterns: WorkflowPattern[]
  ): Promise<WorkflowGenerationResult> {
    const chunks: WorkflowChunk[] = [];
    const startTime = Date.now();
    
    // Get relevant knowledge context
    const relevantContext = knowledgeLoader.getRelevantContext(
      `${state.understanding.intent} ${JSON.stringify(state.understanding.entities)}`
    );
    const bestPractices = knowledgeLoader.getBestPractices();
    
    // Build generation prompt
    const systemPrompt = new SystemMessage(`You are an expert at creating Serverless Workflow 1.0.0 specifications.
You have access to comprehensive knowledge about System Integrator (SI) workflow creation patterns and best practices.

WORKFLOW GENERATION CONTEXT:
${relevantContext}

BEST PRACTICES TO FOLLOW:
${bestPractices.slice(0, 5).join('\n')}

USER REQUEST ANALYSIS:
User Intent: ${state.understanding.intent}
Confidence: ${state.understanding.confidence}
Entities: ${JSON.stringify(state.understanding.entities, null, 2)}
Requirements: ${JSON.stringify(state.understanding.requirements, null, 2)}

AVAILABLE PATTERNS FOR REFERENCE:
${JSON.stringify(patterns.map(p => ({
  name: p.name,
  description: p.description,
  specification: p.specification,
})), null, 2)}

Generate a Serverless Workflow 1.0.0 specification that:
1. Uses appropriate step types (HTTP Trigger, Evaluate Step, Logic Step, etc.)
2. Implements proper error handling with Try blocks where needed
3. Uses subflows for modular organization
4. Follows security best practices (secrets in vaults, credential steps)
5. Includes proper variable management and environment configuration
6. Has complete metadata (id, name, version, description)
7. Defines all necessary states, functions, and events

Respond with a valid JSON workflow specification that follows the Serverless Workflow 1.0.0 standard.`);
    
    const userMessage = this.getLatestUserMessage(state) || "Generate workflow based on requirements";
    
    // Generate workflow
    const response = await this.llm.invoke([
      systemPrompt,
      new HumanMessage(userMessage),
    ]);
    
    let specification: Record<string, any>;
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        specification = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("No valid JSON found in response");
      }
    } catch (error) {
      log.warn("Failed to parse workflow specification, using fallback", { error });
      specification = this.createFallbackWorkflow(state, patterns);
    }
    
    // Create progressive chunks
    chunks.push(
      this.createChunk("metadata", {
        id: specification.id,
        name: specification.name,
        version: specification.version,
        description: specification.description,
      }, 20),
      this.createChunk("states", specification.states, 50),
      this.createChunk("functions", specification.functions, 70),
      this.createChunk("events", specification.events, 85),
      this.createChunk("errors", specification.errors, 95),
      this.createChunk("complete", { complete: true }, 100),
    );
    
    return {
      specification,
      chunks,
      patternsUsed: patterns.map(p => p.patternId),
      generationTime: Date.now() - startTime,
      validationStatus: {
        isValid: false,
        errors: [],
        warnings: [],
      },
    };
  }
  
  /**
   * Create a workflow chunk
   */
  private createChunk(
    type: WorkflowChunk["chunkType"],
    content: any,
    progress: number
  ): WorkflowChunk {
    return {
      chunkId: `chunk-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      chunkType: type,
      content,
      progress,
      timestamp: new Date().toISOString(),
    };
  }
  
  /**
   * Create fallback workflow when generation fails
   */
  private createFallbackWorkflow(
    state: EnhancedState,
    patterns: WorkflowPattern[]
  ): Record<string, any> {
    const basePattern = patterns[0] || {
      specification: {
        states: [
          {
            name: "Start",
            type: "operation",
            actionMode: "sequential",
            actions: [{ functionRef: "processTask" }],
            end: true,
          },
        ],
      },
    };
    
    return {
      id: `workflow-${Date.now()}`,
      name: state.understanding.entities.workflowType || "Generated Workflow",
      version: "1.0.0",
      description: `Workflow generated for: ${state.understanding.intent}`,
      specVersion: "1.0",
      start: "Start",
      ...basePattern.specification,
      functions: [
        {
          name: "processTask",
          operation: "http://platform/api/process",
          type: "rest",
        },
      ],
    };
  }
  
  /**
   * Validate workflow specification
   */
  private async validateWorkflow(specification: Record<string, any>): Promise<{
    isValid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    
    // Required fields validation
    if (!specification.id) errors.push("Missing required field: id");
    if (!specification.name) errors.push("Missing required field: name");
    if (!specification.version) errors.push("Missing required field: version");
    if (!specification.specVersion) warnings.push("Missing specVersion, assuming 1.0");
    
    // States validation
    if (!specification.states || specification.states.length === 0) {
      errors.push("Workflow must have at least one state");
    } else {
      specification.states.forEach((state: any, index: number) => {
        if (!state.name) errors.push(`State at index ${index} missing name`);
        if (!state.type) errors.push(`State ${state.name || index} missing type`);
        
        // Validate state types
        const validTypes = ["operation", "switch", "foreach", "parallel", "inject", "callback", "event", "sleep"];
        if (state.type && !validTypes.includes(state.type)) {
          errors.push(`State ${state.name} has invalid type: ${state.type}`);
        }
      });
    }
    
    // Start state validation
    if (specification.start) {
      const startState = specification.states?.find((s: any) => s.name === specification.start);
      if (!startState) {
        errors.push(`Start state "${specification.start}" not found in states`);
      }
    } else if (specification.states?.length > 0) {
      warnings.push("No start state specified, will use first state");
    }
    
    // Functions validation
    if (specification.functions) {
      specification.functions.forEach((func: any, index: number) => {
        if (!func.name) errors.push(`Function at index ${index} missing name`);
        if (!func.operation && !func.expression) {
          errors.push(`Function ${func.name || index} must have either operation or expression`);
        }
      });
    }
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }
  
  /**
   * Identify changes between two workflow specifications
   */
  private identifyChanges(
    oldSpec: Record<string, any> | undefined,
    newSpec: Record<string, any>
  ): string[] {
    const changes: string[] = [];
    
    if (!oldSpec) {
      changes.push("Initial workflow creation");
      return changes;
    }
    
    // Check metadata changes
    if (oldSpec.name !== newSpec.name) changes.push(`Name changed from "${oldSpec.name}" to "${newSpec.name}"`);
    if (oldSpec.version !== newSpec.version) changes.push(`Version updated to ${newSpec.version}`);
    
    // Check state changes
    const oldStates = new Set(oldSpec.states?.map((s: any) => s.name) || []);
    const newStates = new Set(newSpec.states?.map((s: any) => s.name) || []);
    
    const addedStates = Array.from(newStates).filter(s => !oldStates.has(s));
    const removedStates = Array.from(oldStates).filter(s => !newStates.has(s));
    
    if (addedStates.length > 0) changes.push(`Added states: ${addedStates.join(', ')}`);
    if (removedStates.length > 0) changes.push(`Removed states: ${removedStates.join(', ')}`);
    
    // Check function changes
    const oldFunctions = new Set(oldSpec.functions?.map((f: any) => f.name) || []);
    const newFunctions = new Set(newSpec.functions?.map((f: any) => f.name) || []);
    
    const addedFunctions = Array.from(newFunctions).filter(f => !oldFunctions.has(f));
    const removedFunctions = Array.from(oldFunctions).filter(f => !newFunctions.has(f));
    
    if (addedFunctions.length > 0) changes.push(`Added functions: ${addedFunctions.join(', ')}`);
    if (removedFunctions.length > 0) changes.push(`Removed functions: ${removedFunctions.join(', ')}`);
    
    return changes;
  }
  
  /**
   * Stream workflow generation results
   */
  private async streamWorkflowGeneration(
    result: WorkflowGenerationResult,
    state: EnhancedState
  ): Promise<void> {
    for (const chunk of result.chunks) {
      await this.streamChunk(chunk, state);
      // Simulate progressive generation delay
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  
  /**
   * Stream a chunk of data
   */
  private async streamChunk(chunk: WorkflowChunk, state: EnhancedState): Promise<void> {
    // In a real implementation, this would send to a streaming endpoint
    log.debug("Streaming workflow chunk", {
      sessionId: state.sessionMetadata.sessionId,
      chunkId: chunk.chunkId,
      chunkType: chunk.chunkType,
      progress: chunk.progress,
    });
  }
  
  /**
   * Generate response message for workflow generation
   */
  private generateWorkflowResponse(
    result: WorkflowGenerationResult,
    validation: { isValid: boolean; errors: string[]; warnings: string[] }
  ): string {
    let response = "✅ **Workflow Generated Successfully**\n\n";
    
    // Add specification summary
    const spec = result.specification;
    response += `📋 **Workflow Details:**\n`;
    response += `• Name: ${spec.name}\n`;
    response += `• Version: ${spec.version}\n`;
    response += `• States: ${spec.states?.length || 0}\n`;
    response += `• Functions: ${spec.functions?.length || 0}\n`;
    
    if (spec.events?.length > 0) {
      response += `• Events: ${spec.events.length}\n`;
    }
    
    // Add pattern information
    if (result.patternsUsed.length > 0) {
      response += `\n🎯 **Patterns Applied:**\n`;
      result.patternsUsed.forEach(patternId => {
        const pattern = this.knowledgePatterns.find(p => p.patternId === patternId);
        if (pattern) {
          response += `• ${pattern.name}: ${pattern.description}\n`;
        }
      });
    }
    
    // Add validation results
    response += `\n✔️ **Validation Status:**\n`;
    if (validation.isValid) {
      response += `• ✅ Workflow is valid and ready for deployment\n`;
    } else {
      response += `• ❌ Validation failed with ${validation.errors.length} error(s)\n`;
      validation.errors.slice(0, 3).forEach(error => {
        response += `  - ${error}\n`;
      });
    }
    
    if (validation.warnings.length > 0) {
      response += `• ⚠️ ${validation.warnings.length} warning(s) found\n`;
      validation.warnings.slice(0, 2).forEach(warning => {
        response += `  - ${warning}\n`;
      });
    }
    
    // Add generation metrics
    response += `\n📊 **Generation Metrics:**\n`;
    response += `• Generation time: ${result.generationTime}ms\n`;
    response += `• Chunks generated: ${result.chunks.length}\n`;
    
    // Add next steps
    response += `\n**Next Steps:**\n`;
    if (validation.isValid) {
      response += `• Review the generated workflow\n`;
      response += `• Make any necessary refinements\n`;
      response += `• Deploy to your target environment\n`;
    } else {
      response += `• Fix validation errors\n`;
      response += `• Review and refine the workflow\n`;
      response += `• Re-validate before deployment\n`;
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
}

/**
 * Workflow Agent Node for LangGraph integration
 * This function wraps the WorkflowAgent class for use as a LangGraph node
 */
export const workflowAgentNode = traceable(async function workflowAgentNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  const agent = new WorkflowAgent();
  const result = await agent.processWorkflowGeneration(state as any as EnhancedState, config);
  
  // Return the updated state with the generated workflow
  return {
    ...result,
    // Ensure workflow drafts are properly set in workflowManagement
    workflowManagement: {
      ...state.workflowManagement,
      drafts: result.workflowManagement?.drafts || [],
      currentDraftId: result.workflowManagement?.currentDraftId,
      isRefinement: false,
      versionHistory: result.workflowManagement?.versionHistory || [],
      deploymentReady: false,
    },
  };
}, {
  name: "workflow_agent_node",
  run_type: "agent",
  tags: ["workflow", "generation"],
})