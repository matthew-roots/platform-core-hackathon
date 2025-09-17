/**
 * Refinement Agent
 * 
 * Specialized agent for refining existing workflow drafts based on user feedback,
 * preserving existing functionality while incorporating new requirements
 */

import { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage, HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import log from "encore.dev/log";
import { EnhancedState as ConversationState } from "../state/enhanced-state";
import { getLLMConfig } from "../../config/llm.config";
import { traceable } from "langsmith/traceable";
import { knowledgeLoader } from "../../services/knowledge-loader.service";

/**
 * Refinement operation types
 */
export interface RefinementOperation {
  type: "add" | "modify" | "remove" | "reorganize" | "optimize";
  target: string; // What part of the workflow
  description: string;
  rationale: string;
  impact: "minor" | "moderate" | "major";
}

/**
 * Refinement analysis result
 */
export interface RefinementAnalysis {
  requestedChanges: string[];
  operations: RefinementOperation[];
  preservedFeatures: string[];
  potentialConflicts: string[];
  estimatedComplexity: number; // 1-10 scale
}

/**
 * Version comparison result
 */
export interface VersionComparison {
  previousVersion: number;
  newVersion: number;
  addedElements: string[];
  modifiedElements: string[];
  removedElements: string[];
  changesApplied: string[];
}

/**
 * Get configured LLM instance for refinement
 */
function getRefinementLLM(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: 0.3, // Lower for precise refinements
      maxTokens: 3000,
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
      temperature: 0.3,
      maxTokens: 3000,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured");
  }
}

/**
 * Refinement Agent class
 */
export class RefinementAgent {
  private llm: ChatOpenAI | ChatAnthropic;
  
  constructor() {
    this.llm = getRefinementLLM();
  }
  
  /**
   * Process refinement node
   */
  async processRefinement(
    state: ConversationState,
    config?: RunnableConfig
  ): Promise<Partial<ConversationState>> {
    const startTime = Date.now();
    
    log.info("🔧 Refinement Agent: Refining workflow based on feedback", {
      sessionId: state.sessionMetadata?.sessionId || state.metadata?.sessionId,
      currentVersion: state.workflow?.currentVersion || 0,
      draftsCount: state.workflow?.drafts?.length || 0,
    });
    
    try {
      // Get the latest workflow draft
      const currentDraft = this.getCurrentDraft(state);
      if (!currentDraft) {
        throw new Error("No workflow draft available for refinement");
      }
      
      // Analyze refinement requirements
      const analysis = await this.analyzeRefinementRequirements(state, currentDraft);
      
      // Apply refinements to workflow
      const refinedSpec = await this.applyRefinements(currentDraft.specification, analysis, state);
      
      // Compare versions
      const comparison = this.compareVersions(currentDraft.specification, refinedSpec);
      
      // Validate refinements
      const validationResult = await this.validateRefinements(refinedSpec, analysis);
      
      // Create new draft
      const currentVersion = state.workflow?.currentVersion || 0;
      const newDraft = {
        id: `draft-${Date.now()}`,
        version: currentVersion + 1,
        generatedAt: new Date().toISOString(),
        triggerMessage: this.getLatestUserMessage(state) || "Refinement request",
        specification: refinedSpec,
        changes: comparison.changesApplied,
        refinementNotes: `Applied ${analysis.operations.length} refinement operations. Preserved ${analysis.preservedFeatures.length} existing features.`,
      };
      
      // Update state using enhanced state structure
      const updates: Partial<ConversationState> = {
        workflow: {
          ...state.workflow,
          drafts: [...(state.workflow?.drafts || []), newDraft],
          currentDraftId: newDraft.id,
          currentVersion: newDraft.version,
        },
        coordination: {
          ...state.coordination,
          activeAgents: new Set([...(state.coordination?.activeAgents || []), "refinement"]),
          completedAgents: new Set([...(state.coordination?.completedAgents || []), "refinement"]),
          agentProgress: {
            ...state.coordination?.agentProgress,
            refinement: {
              status: "completed",
              endTime: new Date().toISOString(),
              progress: 100,
              output: {
                analysis,
                comparison,
                validationResult,
              },
            },
          },
          currentPhase: "refinement",
        },
      };
      
      // Generate response message
      const responseMessage = this.generateRefinementResponse(analysis, comparison, validationResult);
      updates.messages = [...state.messages, new AIMessage(responseMessage)];
      
      return updates;
    } catch (error) {
      log.error("Refinement Agent error", { error });
      
      return {
        errorRecovery: {
          ...state.errorRecovery,
          errors: [
            ...(state.errorRecovery?.errors || []),
            {
              timestamp: new Date().toISOString(),
              agent: "refinement",
              error: error instanceof Error ? error.message : String(error),
              recovered: false,
            },
          ],
        },
        messages: [...state.messages, new AIMessage(`❌ Refinement failed: ${error instanceof Error ? error.message : String(error)}`)],
      };
    }
  }
  
  /**
   * Analyze refinement requirements from user feedback
   */
  private async analyzeRefinementRequirements(
    state: ConversationState,
    currentDraft: any
  ): Promise<RefinementAnalysis> {
    const userMessage = this.getLatestUserMessage(state) || "";
    
    // Load knowledge for context
    await knowledgeLoader.loadKnowledge();
    const relevantContext = knowledgeLoader.getRelevantContext(userMessage);
    
    // Extract all existing workflow elements that should be preserved by default
    const existingStates = currentDraft.specification.states?.map((s: any) => s.name) || [];
    const existingFunctions = currentDraft.specification.functions?.map((f: any) => f.name) || [];
    const existingEvents = currentDraft.specification.events?.map((e: any) => e.name) || [];
    
    const systemPrompt = new SystemMessage(`You are an expert at analyzing workflow refinement requirements with deep knowledge of SI workflow patterns.

Analyze the user's feedback and determine what changes need to be made to the existing workflow.
IMPORTANT: Unless the user explicitly asks to remove something, ALL existing workflow elements should be preserved.

Current workflow summary:
${JSON.stringify(this.summarizeWorkflow(currentDraft.specification), null, 2)}

Existing elements that should be preserved by default:
- States: ${existingStates.join(', ') || 'none'}
- Functions: ${existingFunctions.join(', ') || 'none'}
- Events: ${existingEvents.join(', ') || 'none'}

User's request: "${userMessage}"

Identify:
1. What NEW changes the user is requesting (additions, modifications)
2. What operations are needed (add, modify, remove, reorganize, optimize)
3. What existing features must be preserved (DEFAULT: ALL existing elements unless explicitly told to remove)
4. Any potential conflicts between new requirements and existing functionality
5. Complexity of the requested changes (1-10 scale)

CRITICAL: 
- If the user says "add", "include", "also", "additionally" - these are ADD operations, preserve everything else
- If the user says "change", "modify", "update" - these are MODIFY operations for specific elements only
- If the user says "remove", "delete", "drop" - these are REMOVE operations (rare)
- By default, include ALL existing states, functions, and events in preservedFeatures

Respond with a JSON object:
{
  "requestedChanges": ["array of specific change requests"],
  "operations": [
    {
      "type": "add|modify|remove|reorganize|optimize",
      "target": "specific workflow element",
      "description": "what to do",
      "rationale": "why this change is needed",
      "impact": "minor|moderate|major"
    }
  ],
  "preservedFeatures": ["array of ALL existing features to keep - should include all current states, functions, events unless explicitly removing"],
  "potentialConflicts": ["array of potential issues"],
  "estimatedComplexity": 1-10
}`);
    
    const response = await this.llm.invoke([
      systemPrompt,
      new HumanMessage(`Analyze this refinement request for the workflow: ${userMessage}`),
    ]);
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const analysis = JSON.parse(jsonMatch[0]) as RefinementAnalysis;
        
        // Ensure all existing elements are in preservedFeatures unless explicitly being removed
        const allExistingElements = [
          ...existingStates.map(s => `state:${s}`),
          ...existingFunctions.map(f => `function:${f}`),
          ...existingEvents.map(e => `event:${e}`)
        ];
        
        // Add any missing existing elements to preservedFeatures
        for (const element of allExistingElements) {
          const [type, name] = element.split(':');
          const isBeingRemoved = analysis.operations.some(op => 
            op.type === "remove" && 
            op.target.toLowerCase().includes(name.toLowerCase())
          );
          
          if (!isBeingRemoved && !analysis.preservedFeatures.includes(element)) {
            analysis.preservedFeatures.push(element);
          }
        }
        
        return analysis;
      }
    } catch (error) {
      log.warn("Failed to parse refinement analysis, using defaults", { error });
    }
    
    // Default analysis - preserve everything
    return {
      requestedChanges: ["Add refinements to workflow"],
      operations: [],
      preservedFeatures: [
        ...existingStates.map(s => `state:${s}`),
        ...existingFunctions.map(f => `function:${f}`),
        ...existingEvents.map(e => `event:${e}`),
        "metadata",
        "version",
        "id",
        "name",
        "description"
      ],
      potentialConflicts: [],
      estimatedComplexity: 5,
    };
  }
  
  /**
   * Apply refinements to workflow specification
   */
  private async applyRefinements(
    specification: Record<string, any>,
    analysis: RefinementAnalysis,
    state: ConversationState
  ): Promise<Record<string, any>> {
    // Load knowledge context for refinement
    await knowledgeLoader.loadKnowledge();
    const relevantContext = knowledgeLoader.getRelevantContext(
      `${this.getLatestUserMessage(state)} refinement workflow`
    );
    const bestPractices = knowledgeLoader.getBestPractices();
    
    const systemPrompt = new SystemMessage(`You are an expert at refining Serverless Workflow 1.0.0 specifications.
You have access to comprehensive knowledge about System Integrator (SI) workflow patterns and best practices.

REFINEMENT KNOWLEDGE CONTEXT:
${relevantContext}

BEST PRACTICES TO APPLY:
${bestPractices.slice(0, 5).join('\n')}

Your task is to MERGE the requested refinements with the existing workflow, preserving ALL existing functionality while adding the new requirements.

CRITICAL INSTRUCTIONS:
1. Start with the COMPLETE current specification provided below
2. ADD new elements mentioned in the refinement request
3. MODIFY existing elements ONLY if explicitly requested
4. PRESERVE ALL existing states, functions, and events unless explicitly asked to remove them
5. The output must contain ALL original workflow elements PLUS the refinements
6. Apply SI best practices like proper error handling, subflow organization, and security

Current specification that MUST be preserved (with additions/modifications):
${JSON.stringify(specification, null, 2)}

Refinement operations to apply:
${JSON.stringify(analysis.operations, null, 2)}

Features that MUST be preserved:
${JSON.stringify(analysis.preservedFeatures, null, 2)}

User's refinement request:
"${this.getLatestUserMessage(state) || "Apply refinements"}"

IMPORTANT MERGE RULES:
1. If adding new states, keep ALL existing states and ADD the new ones
2. If adding new functions, keep ALL existing functions and ADD the new ones
3. If modifying a state, only change that specific state, keep all others unchanged
4. Never remove elements unless explicitly requested with a "remove" operation
5. Maintain the same structure and format as the original specification
6. Ensure state transitions remain valid (update "end" fields if adding states in sequence)
7. Apply SI patterns when relevant (Try blocks for error handling, subflows for grouping, etc.)

Generate the COMPLETE refined Serverless Workflow 1.0.0 specification as valid JSON that includes BOTH the original workflow AND the refinements.`);
    
    const refinementContext = new HumanMessage(`Merge the following refinements into the existing workflow:
    
Original workflow has these states: ${specification.states?.map((s: any) => s.name).join(', ') || 'none'}
Original workflow has these functions: ${specification.functions?.map((f: any) => f.name).join(', ') || 'none'}

User requests: ${this.getLatestUserMessage(state)}

Remember: The output must contain ALL original elements PLUS the new refinements.`);
    
    const response = await this.llm.invoke([
      systemPrompt,
      refinementContext,
    ]);
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const refined = JSON.parse(jsonMatch[0]);
        
        // Validation: Ensure we haven't lost any original states
        const originalStates = new Set(specification.states?.map((s: any) => s.name) || []);
        const refinedStates = new Set(refined.states?.map((s: any) => s.name) || []);
        
        // Check if we've preserved original states
        for (const originalState of originalStates) {
          if (!refinedStates.has(originalState) && 
              !analysis.operations.some(op => 
                op.type === "remove" && 
                op.target.toLowerCase().includes(originalState.toLowerCase())
              )) {
            log.warn(`Original state "${originalState}" missing in refined spec, adding it back`);
            // Find and add the original state back if it was accidentally removed
            const originalStateObj = specification.states?.find((s: any) => s.name === originalState);
            if (originalStateObj && refined.states) {
              refined.states.push(originalStateObj);
            }
          }
        }
        
        // Similar check for functions
        const originalFunctions = new Set(specification.functions?.map((f: any) => f.name) || []);
        const refinedFunctions = new Set(refined.functions?.map((f: any) => f.name) || []);
        
        for (const originalFunc of originalFunctions) {
          if (!refinedFunctions.has(originalFunc) && 
              !analysis.operations.some(op => 
                op.type === "remove" && 
                op.target.toLowerCase().includes(originalFunc.toLowerCase())
              )) {
            log.warn(`Original function "${originalFunc}" missing in refined spec, adding it back`);
            const originalFuncObj = specification.functions?.find((f: any) => f.name === originalFunc);
            if (originalFuncObj) {
              if (!refined.functions) refined.functions = [];
              refined.functions.push(originalFuncObj);
            }
          }
        }
        
        return refined;
      }
    } catch (error) {
      log.error("Failed to parse refined specification, returning original", { error });
      return specification;
    }
    
    return specification;
  }
  
  /**
   * Compare two workflow versions
   */
  private compareVersions(
    oldSpec: Record<string, any>,
    newSpec: Record<string, any>
  ): VersionComparison {
    const comparison: VersionComparison = {
      previousVersion: oldSpec.version || 1,
      newVersion: (oldSpec.version || 1) + 1,
      addedElements: [],
      modifiedElements: [],
      removedElements: [],
      changesApplied: [],
    };
    
    // Compare states
    const oldStates = new Set(oldSpec.states?.map((s: any) => s.name) || []);
    const newStates = new Set(newSpec.states?.map((s: any) => s.name) || []);
    
    // Added states
    newStates.forEach(state => {
      if (!oldStates.has(state)) {
        comparison.addedElements.push(`State: ${state}`);
        comparison.changesApplied.push(`Added state "${state}"`);
      }
    });
    
    // Removed states
    oldStates.forEach(state => {
      if (!newStates.has(state)) {
        comparison.removedElements.push(`State: ${state}`);
        comparison.changesApplied.push(`Removed state "${state}"`);
      }
    });
    
    // Check for modified states (simplified check)
    const commonStates = Array.from(oldStates).filter(s => newStates.has(s));
    commonStates.forEach(stateName => {
      const oldState = oldSpec.states?.find((s: any) => s.name === stateName);
      const newState = newSpec.states?.find((s: any) => s.name === stateName);
      
      if (JSON.stringify(oldState) !== JSON.stringify(newState)) {
        comparison.modifiedElements.push(`State: ${stateName}`);
        comparison.changesApplied.push(`Modified state "${stateName}"`);
      }
    });
    
    // Compare functions
    const oldFunctions = new Set(oldSpec.functions?.map((f: any) => f.name) || []);
    const newFunctions = new Set(newSpec.functions?.map((f: any) => f.name) || []);
    
    newFunctions.forEach(func => {
      if (!oldFunctions.has(func)) {
        comparison.addedElements.push(`Function: ${func}`);
        comparison.changesApplied.push(`Added function "${func}"`);
      }
    });
    
    oldFunctions.forEach(func => {
      if (!newFunctions.has(func)) {
        comparison.removedElements.push(`Function: ${func}`);
        comparison.changesApplied.push(`Removed function "${func}"`);
      }
    });
    
    return comparison;
  }
  
  /**
   * Validate refinements
   */
  private async validateRefinements(
    specification: Record<string, any>,
    analysis: RefinementAnalysis
  ): Promise<{ isValid: boolean; issues: string[] }> {
    const issues: string[] = [];
    
    // Check if required features are preserved
    for (const feature of analysis.preservedFeatures) {
      if (!this.featureExists(specification, feature)) {
        issues.push(`Required feature "${feature}" not preserved`);
      }
    }
    
    // Check for conflicts
    if (analysis.potentialConflicts.length > 0) {
      issues.push(...analysis.potentialConflicts.map(c => `Potential conflict: ${c}`));
    }
    
    // Basic workflow validation
    if (!specification.states || specification.states.length === 0) {
      issues.push("Workflow has no states");
    }
    
    if (!specification.id || !specification.name || !specification.version) {
      issues.push("Missing required metadata fields");
    }
    
    return {
      isValid: issues.length === 0,
      issues,
    };
  }
  
  /**
   * Check if a feature exists in the specification
   */
  private featureExists(specification: Record<string, any>, feature: string): boolean {
    // Simple check - in production, this would be more sophisticated
    const specString = JSON.stringify(specification).toLowerCase();
    return specString.includes(feature.toLowerCase());
  }
  
  /**
   * Summarize workflow for analysis
   */
  private summarizeWorkflow(specification: Record<string, any>): Record<string, any> {
    return {
      id: specification.id,
      name: specification.name,
      version: specification.version,
      stateCount: specification.states?.length || 0,
      stateNames: specification.states?.map((s: any) => s.name) || [],
      functionCount: specification.functions?.length || 0,
      functionNames: specification.functions?.map((f: any) => f.name) || [],
      hasEvents: !!(specification.events?.length > 0),
      hasErrors: !!(specification.errors?.length > 0),
    };
  }
  
  /**
   * Generate response message for refinement
   */
  private generateRefinementResponse(
    analysis: RefinementAnalysis,
    comparison: VersionComparison,
    validation: { isValid: boolean; issues: string[] }
  ): string {
    let response = "🔧 **Workflow Refinement Complete**\n\n";
    
    // Summary of changes
    response += `📊 **Refinement Summary:**\n`;
    response += `• Version: ${comparison.previousVersion} → ${comparison.newVersion}\n`;
    response += `• Operations applied: ${analysis.operations.length}\n`;
    response += `• Complexity: ${analysis.estimatedComplexity}/10\n\n`;
    
    // Changes applied
    if (comparison.changesApplied.length > 0) {
      response += `✅ **Changes Applied:**\n`;
      comparison.changesApplied.forEach(change => {
        response += `• ${change}\n`;
      });
      response += "\n";
    }
    
    // Preserved features
    if (analysis.preservedFeatures.length > 0) {
      response += `🔒 **Preserved Features:**\n`;
      analysis.preservedFeatures.slice(0, 5).forEach(feature => {
        response += `• ${feature}\n`;
      });
      if (analysis.preservedFeatures.length > 5) {
        response += `• ... and ${analysis.preservedFeatures.length - 5} more\n`;
      }
      response += "\n";
    }
    
    // Validation status
    response += `✔️ **Validation Status:**\n`;
    if (validation.isValid) {
      response += `• ✅ All refinements validated successfully\n`;
    } else {
      response += `• ⚠️ ${validation.issues.length} issue(s) found:\n`;
      validation.issues.slice(0, 3).forEach(issue => {
        response += `  - ${issue}\n`;
      });
    }
    
    // Impact assessment
    response += `\n📈 **Impact Assessment:**\n`;
    analysis.operations.forEach(op => {
      const impactEmoji = op.impact === "minor" ? "🟢" : op.impact === "moderate" ? "🟡" : "🔴";
      response += `• ${impactEmoji} ${op.type} ${op.target}: ${op.impact} impact\n`;
    });
    
    // Next steps
    response += `\n**Next Steps:**\n`;
    if (validation.isValid) {
      response += `• Review the refined workflow\n`;
      response += `• Test with sample data\n`;
      response += `• Deploy when ready\n`;
    } else {
      response += `• Address validation issues\n`;
      response += `• Review conflicting requirements\n`;
      response += `• Provide additional clarification if needed\n`;
    }
    
    return response;
  }
  
  /**
   * Get current workflow draft
   */
  private getCurrentDraft(state: ConversationState): any {
    // Check both old and new state structures for compatibility
    const drafts = state.workflow?.drafts || state.workflowManagement?.drafts;
    
    if (!drafts || drafts.length === 0) {
      return null;
    }
    
    // Get the latest draft
    return drafts[drafts.length - 1];
  }
  
  /**
   * Get the latest user message
   */
  private getLatestUserMessage(state: ConversationState): string | null {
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
 * Refinement Agent Node for LangGraph integration
 * 
 * This function wraps the RefinementAgent class for use as a LangGraph node
 */
export const refinementAgentNode = traceable(async function refinementAgentNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  const agent = new RefinementAgent();
  return agent.processRefinement(state, config);
}, {
  name: "refinement_agent_node",
  run_type: "agent",
  tags: ["refinement", "workflow"],
})