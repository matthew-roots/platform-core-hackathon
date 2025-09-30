/**
 * Supervisor Orchestrator
 * 
 * Central coordinator that manages agent delegation, routing, and workflow orchestration
 * using LangGraph's StateGraph pattern for complex multi-agent coordination
 */

import { StateGraph, END, START } from "@langchain/langgraph";
import { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage, HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import log from "encore.dev/log";
import { EnhancedState, EnhancedStateAnnotation } from "../state/enhanced-state";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import { getLLMConfig } from "../../config/llm.config";

/**
 * Agent types that can be delegated to
 */
export enum AgentType {
  INTENT = "intent",
  WORKFLOW = "workflow",
  REFINEMENT = "refinement",
  VALIDATION = "validation",
  RAG = "rag",
  DEPLOYMENT = "deployment",
}

/**
 * Routing decision from supervisor
 */
export interface RoutingDecision {
  nextAgent: AgentType | "end";
  reason: string;
  parallel?: AgentType[];
  context?: Record<string, any>;
  priority?: number;
}

/**
 * Agent capability definitions for routing decisions
 */
const AGENT_CAPABILITIES = {
  [AgentType.INTENT]: {
    capabilities: ["natural language understanding", "intent classification", "entity extraction"],
    inputRequirements: ["user message"],
    outputProvides: ["intent", "confidence", "entities"],
  },
  [AgentType.WORKFLOW]: {
    capabilities: ["workflow generation", "DSL creation", "pattern matching"],
    inputRequirements: ["intent", "requirements"],
    outputProvides: ["workflow specification", "workflow draft"],
  },
  [AgentType.REFINEMENT]: {
    capabilities: ["workflow refinement", "iterative improvement", "user feedback incorporation"],
    inputRequirements: ["workflow draft", "user feedback"],
    outputProvides: ["refined workflow", "change summary"],
  },
  [AgentType.VALIDATION]: {
    capabilities: ["specification validation", "syntax checking", "business rule validation"],
    inputRequirements: ["workflow specification"],
    outputProvides: ["validation results", "errors", "warnings"],
  },
  [AgentType.RAG]: {
    capabilities: ["knowledge retrieval", "pattern search", "documentation lookup"],
    inputRequirements: ["query", "context"],
    outputProvides: ["retrieved documents", "patterns", "examples"],
  },
  [AgentType.DEPLOYMENT]: {
    capabilities: ["deployment preparation", "environment configuration", "approval workflow"],
    inputRequirements: ["validated workflow", "target environment"],
    outputProvides: ["deployment config", "deployment status"],
  },
};

/**
 * Get configured LLM instance
 */
function getLLMInstance(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: 0.3, // Lower temperature for more consistent routing
      maxTokens: 1000,
      streaming: false, // Supervisor doesn't need streaming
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
      maxTokens: 1000,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured");
  }
}

/**
 * Supervisor Orchestrator class
 */
export class SupervisorOrchestrator {
  private llm: ChatOpenAI | ChatAnthropic;
  private graph: StateGraph<EnhancedState, EnhancedState>;
  
  constructor() {
    this.llm = getLLMInstance();
    this.graph = this.buildGraph();
  }
  
  /**
   * Build the supervisor state graph
   */
  private buildGraph(): StateGraph<EnhancedState, EnhancedState> {
    const graph = new StateGraph(EnhancedStateAnnotation);
    
    // Add supervisor node
    graph.addNode("supervisor", this.supervisorNode.bind(this));
    
    // Add entry point
    graph.addEdge(START, "supervisor");
    
    // Add conditional routing from supervisor
    graph.addConditionalEdges(
      "supervisor",
      this.determineNextStep.bind(this),
      {
        [AgentType.INTENT]: AgentType.INTENT,
        [AgentType.WORKFLOW]: AgentType.WORKFLOW,
        [AgentType.REFINEMENT]: AgentType.REFINEMENT,
        [AgentType.VALIDATION]: AgentType.VALIDATION,
        [AgentType.RAG]: AgentType.RAG,
        [AgentType.DEPLOYMENT]: AgentType.DEPLOYMENT,
        "end": END,
      }
    );
    
    // Add edges from agents back to supervisor
    Object.values(AgentType).forEach(agent => {
      graph.addNode(agent, this.createAgentPlaceholder(agent));
      graph.addEdge(agent, "supervisor");
    });
    
    return graph;
  }
  
  /**
   * Supervisor node - analyzes state and makes routing decisions
   */
  private async supervisorNode(
    state: EnhancedState,
    config?: RunnableConfig
  ): Promise<Partial<EnhancedState>> {
    const startTime = Date.now();
    
    log.info("🎯 Supervisor analyzing state", {
      sessionId: state.sessionMetadata.sessionId,
      phase: state.coordination.currentPhase,
      activeAgents: Array.from(state.coordination.activeAgents),
      completedAgents: Array.from(state.coordination.completedAgents),
    });
    
    try {
      // Check circuit breaker
      if (state.errorRecovery.circuitBreaker.state === "open") {
        const now = Date.now();
        const retryTime = new Date(state.errorRecovery.circuitBreaker.nextRetryTime || 0).getTime();
        
        if (now < retryTime) {
          log.warn("Circuit breaker is open, activating fallback", {
            nextRetryTime: state.errorRecovery.circuitBreaker.nextRetryTime,
          });
          
          return {
            errorRecovery: {
              ...state.errorRecovery,
              fallbackActivated: true,
            },
            finalResponse: "System is temporarily unavailable. Please try again later.",
          };
        } else {
          // Try half-open state
          return {
            errorRecovery: {
              ...state.errorRecovery,
              circuitBreaker: {
                ...state.errorRecovery.circuitBreaker,
                state: "half-open",
              },
            },
          };
        }
      }
      
      // Analyze current state to determine routing
      const routingDecision = await this.analyzeAndRoute(state);
      
      // Update coordination state
      const updates: Partial<EnhancedState> = {
        coordination: {
          ...state.coordination,
          delegationHistory: [
            ...state.coordination.delegationHistory,
            {
              timestamp: new Date().toISOString(),
              fromAgent: "supervisor",
              toAgent: routingDecision.nextAgent,
              reason: routingDecision.reason,
              input: routingDecision.context || {},
            },
          ],
        },
        metrics: {
          ...state.metrics,
          latencies: {
            ...state.metrics.latencies,
            supervisor: [...(state.metrics.latencies.supervisor || []), Date.now() - startTime],
          },
        },
      };
      
      // Handle parallel execution if specified
      if (routingDecision.parallel && routingDecision.parallel.length > 0) {
        updates.coordination!.parallelExecutions = [
          ...state.coordination.parallelExecutions,
          {
            agents: routingDecision.parallel,
            startTime: new Date().toISOString(),
            completed: false,
          },
        ];
      }
      
      return updates;
    } catch (error) {
      log.error("Supervisor error", { error });
      
      return {
        errorRecovery: {
          ...state.errorRecovery,
          errors: [
            ...state.errorRecovery.errors,
            {
              timestamp: new Date().toISOString(),
              agent: "supervisor",
              error: error instanceof Error ? error.message : String(error),
              stack: error instanceof Error ? error.stack : undefined,
              recovered: false,
            },
          ],
          circuitBreaker: {
            ...state.errorRecovery.circuitBreaker,
            failures: state.errorRecovery.circuitBreaker.failures + 1,
            lastFailureTime: new Date().toISOString(),
            state: state.errorRecovery.circuitBreaker.failures >= 3 ? "open" : "closed",
            nextRetryTime: state.errorRecovery.circuitBreaker.failures >= 3
              ? new Date(Date.now() + 30000).toISOString() // 30 second backoff
              : undefined,
          },
        },
      };
    }
  }
  
  /**
   * Analyze state and determine routing
   */
  private async analyzeAndRoute(state: EnhancedState): Promise<RoutingDecision> {
    // Build context for routing decision
    const context = this.buildRoutingContext(state);
    
    // Use LLM for intelligent routing
    const systemPrompt = new SystemMessage(`You are a supervisor orchestrator managing a multi-agent workflow system.

Your role is to analyze the current conversation state and determine which agent should handle the next step.

Available agents and their capabilities:
${JSON.stringify(AGENT_CAPABILITIES, null, 2)}

Current state context:
${JSON.stringify(context, null, 2)}

Respond with a JSON object containing:
{
  "nextAgent": "intent|workflow|refinement|validation|rag|deployment|end",
  "reason": "Brief explanation of routing decision",
  "parallel": ["optional", "list", "of", "agents", "to", "run", "in", "parallel"],
  "context": { "optional": "context", "for": "next agent" },
  "priority": 1-10 (optional, higher is more urgent)
}

Routing rules:
1. If no intent has been identified, route to "intent"
2. If intent is clear but no workflow exists, route to "workflow"
3. If workflow exists but user wants changes, route to "refinement"
4. If workflow needs validation, route to "validation"
5. If knowledge retrieval is needed, route to "rag" (can be parallel)
6. If workflow is validated and ready, route to "deployment"
7. If conversation is complete, route to "end"

Consider running RAG in parallel with other agents when additional context would be helpful.`);
    
    const response = await this.llm.invoke([
      systemPrompt,
      new HumanMessage(`Analyze the current state and determine the next routing step.`),
    ]);
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]) as RoutingDecision;
      }
    } catch (error) {
      log.warn("Failed to parse routing decision, using fallback", { error });
    }
    
    // Fallback routing logic
    return this.fallbackRouting(state);
  }
  
  /**
   * Build context for routing decision
   */
  private buildRoutingContext(state: EnhancedState): Record<string, any> {
    return {
      hasIntent: !!state.understanding.intent,
      intentConfidence: state.understanding.confidence,
      hasWorkflow: state.workflow.drafts.length > 0,
      workflowValidated: !!state.workflow.validationStatus?.isValid,
      deploymentReady: state.workflow.deploymentReady,
      messageCount: state.messages.length,
      currentPhase: state.coordination.currentPhase,
      activeAgents: Array.from(state.coordination.activeAgents),
      completedAgents: Array.from(state.coordination.completedAgents),
      errorCount: state.errorRecovery.errors.length,
      clarificationNeeded: state.understanding.clarificationNeeded,
      lastUserMessage: state.messages
        .filter(m => m._getType?.() === "human" || (m as any).role === "user")
        .slice(-1)[0]?.content,
    };
  }
  
  /**
   * Fallback routing when LLM routing fails
   */
  private fallbackRouting(state: EnhancedState): RoutingDecision {
    // Simple rule-based fallback
    if (!state.understanding.intent) {
      return {
        nextAgent: AgentType.INTENT,
        reason: "No intent identified, routing to intent analysis",
      };
    }
    
    if (state.workflow.drafts.length === 0) {
      return {
        nextAgent: AgentType.WORKFLOW,
        reason: "Intent identified but no workflow, routing to workflow generation",
      };
    }
    
    if (!state.workflow.validationStatus?.isValid) {
      return {
        nextAgent: AgentType.VALIDATION,
        reason: "Workflow exists but not validated, routing to validation",
      };
    }
    
    if (state.workflow.deploymentReady) {
      return {
        nextAgent: AgentType.DEPLOYMENT,
        reason: "Workflow validated and ready, routing to deployment",
      };
    }
    
    return {
      nextAgent: "end",
      reason: "No further action required",
    };
  }
  
  /**
   * Determine next step for conditional routing
   */
  private determineNextStep(state: EnhancedState): string {
    // Get the last delegation decision
    const lastDelegation = state.coordination.delegationHistory.slice(-1)[0];
    return lastDelegation?.toAgent || "end";
  }
  
  /**
   * Create placeholder agent node (to be replaced with actual implementations)
   */
  private createAgentPlaceholder(agentType: AgentType) {
    return async (state: EnhancedState, config?: RunnableConfig): Promise<Partial<EnhancedState>> => {
      const startTime = Date.now();
      
      log.info(`🤖 ${agentType} agent processing`, {
        sessionId: state.sessionMetadata.sessionId,
        agentType,
      });
      
      // Update agent progress
      const updates: Partial<EnhancedState> = {
        coordination: {
          ...state.coordination,
          activeAgents: new Set([...state.coordination.activeAgents, agentType]),
          agentProgress: {
            ...state.coordination.agentProgress,
            [agentType]: {
              status: "active",
              startTime: new Date().toISOString(),
              progress: 0,
            },
          },
        },
      };
      
      // Placeholder implementation - to be replaced with actual agent logic
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Mark agent as completed
      const completedAgents = new Set(state.coordination.completedAgents);
      completedAgents.add(agentType);
      const activeAgents = new Set(state.coordination.activeAgents);
      activeAgents.delete(agentType);
      
      return {
        ...updates,
        coordination: {
          ...state.coordination,
          activeAgents,
          completedAgents,
          agentProgress: {
            ...state.coordination.agentProgress,
            [agentType]: {
              ...state.coordination.agentProgress[agentType],
              status: "completed",
              endTime: new Date().toISOString(),
              progress: 100,
            },
          },
        },
        metrics: {
          ...state.metrics,
          latencies: {
            ...state.metrics.latencies,
            [agentType]: [...(state.metrics.latencies[agentType] || []), Date.now() - startTime],
          },
        },
      };
    };
  }
  
  /**
   * Compile and get the executable graph
   */
  compile() {
    return this.graph.compile();
  }
  
  /**
   * Monitor agent progress and health
   */
  async monitorProgress(state: EnhancedState): Promise<{
    overallProgress: number;
    activeAgents: string[];
    bottlenecks: string[];
    estimatedTimeRemaining: number;
  }> {
    const activeAgents = Array.from(state.coordination.activeAgents);
    const agentProgress = state.coordination.agentProgress;
    
    // Calculate overall progress
    const progressValues = Object.values(agentProgress).map(p => p.progress);
    const overallProgress = progressValues.length > 0
      ? progressValues.reduce((a, b) => a + b, 0) / progressValues.length
      : 0;
    
    // Identify bottlenecks (agents taking longer than expected)
    const bottlenecks: string[] = [];
    Object.entries(agentProgress).forEach(([agent, progress]) => {
      if (progress.status === "active" && progress.startTime) {
        const elapsedMs = Date.now() - new Date(progress.startTime).getTime();
        if (elapsedMs > 10000) { // More than 10 seconds
          bottlenecks.push(agent);
        }
      }
    });
    
    // Estimate time remaining based on historical latencies
    let estimatedTimeRemaining = 0;
    const remainingPhases = this.estimateRemainingPhases(state);
    remainingPhases.forEach(phase => {
      const avgLatency = this.getAverageLatency(state, phase);
      estimatedTimeRemaining += avgLatency;
    });
    
    return {
      overallProgress,
      activeAgents,
      bottlenecks,
      estimatedTimeRemaining,
    };
  }
  
  /**
   * Estimate remaining phases based on current state
   */
  private estimateRemainingPhases(state: EnhancedState): string[] {
    const phases: string[] = [];
    
    if (!state.understanding.intent) phases.push(AgentType.INTENT);
    if (state.workflow.drafts.length === 0) phases.push(AgentType.WORKFLOW);
    if (!state.workflow.validationStatus?.isValid) phases.push(AgentType.VALIDATION);
    if (!state.workflow.deploymentReady) phases.push(AgentType.REFINEMENT);
    if (state.workflow.deploymentReady) phases.push(AgentType.DEPLOYMENT);
    
    return phases;
  }
  
  /**
   * Get average latency for an agent type
   */
  private getAverageLatency(state: EnhancedState, agentType: string): number {
    const latencies = state.metrics.latencies[agentType] || [];
    if (latencies.length === 0) return 5000; // Default 5 seconds
    return latencies.reduce((a, b) => a + b, 0) / latencies.length;
  }
  
  /**
   * Handle error recovery and circuit breaking
   */
  async handleError(
    state: EnhancedState,
    error: Error,
    agent: string
  ): Promise<Partial<EnhancedState>> {
    const retryKey = `${agent}_${error.message}`;
    const retryCount = (state.errorRecovery.retryAttempts[retryKey] || 0) + 1;
    
    // Update error state
    const updates: Partial<EnhancedState> = {
      errorRecovery: {
        ...state.errorRecovery,
        errors: [
          ...state.errorRecovery.errors,
          {
            timestamp: new Date().toISOString(),
            agent,
            error: error.message,
            stack: error.stack,
            recovered: false,
          },
        ],
        retryAttempts: {
          ...state.errorRecovery.retryAttempts,
          [retryKey]: retryCount,
        },
      },
    };
    
    // Check if we should retry
    if (retryCount <= 3) {
      log.info(`Retrying ${agent} (attempt ${retryCount}/3)`, {
        error: error.message,
      });
      
      // Exponential backoff
      await new Promise(resolve => setTimeout(resolve, Math.pow(2, retryCount) * 1000));
      
      return updates;
    }
    
    // Too many retries, update circuit breaker
    const failures = state.errorRecovery.circuitBreaker.failures + 1;
    
    return {
      ...updates,
      errorRecovery: {
        ...updates.errorRecovery!,
        circuitBreaker: {
          state: failures >= 3 ? "open" : "closed",
          failures,
          lastFailureTime: new Date().toISOString(),
          nextRetryTime: failures >= 3
            ? new Date(Date.now() + 60000).toISOString() // 1 minute backoff
            : undefined,
        },
      },
    };
  }
}