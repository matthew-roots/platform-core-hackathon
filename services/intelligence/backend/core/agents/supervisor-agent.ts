/**
 * Supervisor Agent for LangGraph Intelligence Service
 * Coordinates specialized agents and manages workflow generation
 */

import { StateGraph, END, START } from "@langchain/langgraph";
import { traceable } from "langsmith/traceable";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import {
  HumanMessage,
  SystemMessage,
  AIMessage,
} from "@langchain/core/messages";
import { RunnableConfig } from "@langchain/core/runnables";
import {
  EnhancedStateAnnotation as ConversationStateAnnotation,
  EnhancedState as ConversationState,
} from "../state/enhanced-state";
import { detectRefinementIntent } from "../conversation-graph";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import log from "encore.dev/log";
import { getLLMConfig } from "../../config/llm.config";
import { createHybridCheckpointer } from "../hybrid-checkpointer";
import { intentAgentNode } from "./intent-agent";
import { workflowAgentNode } from "./workflow-agent";
import { refinementAgentNode } from "./refinement-agent";
import { validationAgentNode } from "./validation-agent";
// Deployment agent removed - not needed for preprod
// import { deploymentAgentNode } from "./deployment-agent"; // Kept but not used in graph
import { errorHandlerNode } from "../resilience/error-handler";
import { knowledgeLoader } from "../../services/knowledge-loader.service";

// Define supervisor tools for agent coordination
const routeToAgentTool = tool(
  async ({ agentName, task }: { agentName: string; task: string }) => {
    return { agent: agentName, task };
  },
  {
    name: "route_to_agent",
    description: "Route a task to a specialized agent",
    schema: z.object({
      agentName: z.enum(["intent", "workflow", "refinement", "validation"]),
      task: z
        .string()
        .describe("Clear description of what the agent should do"),
    }),
  },
);

const assessProgressTool = tool(
  async ({
    phase,
    percentage,
    remainingTasks,
  }: {
    phase: string;
    percentage: number;
    remainingTasks: number;
  }) => {
    return { phase, percentage, remainingTasks };
  },
  {
    name: "assess_progress",
    description: "Assess the current progress of workflow generation",
    schema: z.object({
      phase: z.string().describe("Current phase of the process"),
      percentage: z.number().min(0).max(100).describe("Completion percentage"),
      remainingTasks: z.number().min(0).describe("Number of remaining tasks"),
    }),
  },
);

/**
 * Get configured LLM instance for supervisor
 */
function getSupervisorLLM(): ChatOpenAI | AzureChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();

  if (config.openai.apiKey) {
    if (config.openai.apiType === "azure" && config.openai.endpoint) {
      const instanceName = config.openai.endpoint
        .replace("https://", "")
        .replace(".openai.azure.com/", "")
        .replace(".openai.azure.com", "");

      return new AzureChatOpenAI({
        azureOpenAIApiKey: config.openai.apiKey,
        azureOpenAIApiInstanceName: instanceName,
        azureOpenAIApiDeploymentName: config.openai.deploymentName,
        azureOpenAIApiVersion: config.openai.apiVersion,
        model: config.openai.model,
        temperature: 0.1, // Low temperature for consistent routing
        maxTokens: 1000,
        streaming: false,
      });
    } else {
      return new ChatOpenAI({
        openAIApiKey: config.openai.apiKey,
        model: config.openai.model,
        temperature: 0.1,
        maxTokens: 1000,
        streaming: false,
      });
    }
  } else if (config.anthropic.apiKey) {
    return new ChatAnthropic({
      anthropicApiKey: config.anthropic.apiKey,
      model: config.anthropic.model,
      temperature: 0.1,
      maxTokens: 1000,
    });
  }

  throw new Error("No LLM configuration available");
}

/**
 * Supervisor decision node - orchestrates agent routing
 */
export const supervisorDecision = traceable(async function supervisorDecision(
  state: ConversationState,
  config?: RunnableConfig,
): Promise<Partial<ConversationState>> {
  // Ensure knowledge is loaded for all agents
  await knowledgeLoader.loadKnowledge();
  
  const llm = getSupervisorLLM().bindTools([
    routeToAgentTool,
    assessProgressTool,
  ]);

  const systemPrompt =
    new SystemMessage(`You are a supervisor agent coordinating the workflow generation process with access to SI workflow knowledge.
  
  Current state analysis:
  - Phase: ${state.coordination?.currentPhase || "initialization"}
  - Intent: ${state.understanding?.intent || "not determined"}
  - Confidence: ${state.understanding?.confidence || 0}
  - Workflow drafts: ${state.workflow?.drafts?.length || 0}
  - Current version: ${state.workflow?.currentVersion || 0}
  - Error count: ${state.errorRecovery?.errors?.length || 0}
  - Progress: ${state.coordination?.agentProgress?.supervisor?.progress || 0}%
  
  Decision criteria:
  1. If intent is unclear or confidence < 0.7, route to intent agent
  2. If intent is clear but no workflow exists, route to workflow agent
  3. If workflow exists and user wants changes, route to refinement agent
  4. If workflow needs validation, route to validation agent
  5. If workflow is validated and user approves, route to deployment agent
  6. If errors occurred, assess severity and determine recovery strategy
  
  Based on the current state and the user's latest message, decide:
  1. Which agent should handle the next step
  2. What specific task that agent should perform
  3. Current progress assessment
  
  Available agents:
  - intent: Understands user intent and extracts requirements
  - workflow: Generates new workflow specifications
  - refinement: Refines existing workflow drafts based on feedback
  - validation: Validates workflow specifications for correctness
  
  Note: Deployment agent is disabled for preprod environment`);

  const lastMessage = state.messages[state.messages.length - 1];

  try {
    const response = await llm.invoke([systemPrompt, lastMessage], config);

    // Extract tool calls
    const toolCalls = response.tool_calls || [];
    const routingDecision = toolCalls.find(
      (tc) => tc.name === "route_to_agent",
    );
    const progressAssessment = toolCalls.find(
      (tc) => tc.name === "assess_progress",
    );

    const updates: Partial<ConversationState> = {
      metadata: {
        ...state.metadata,
        lastUpdateTime: Date.now(),
      },
    };

    if (routingDecision) {
      const { agentName, task } = routingDecision.args;

      log.info("Supervisor routing decision", {
        sessionId: state.sessionMetadata?.sessionId || state.metadata?.sessionId,
        fromPhase: state.coordination?.currentPhase || "unknown",
        toAgent: agentName,
        task,
        confidence: state.understanding?.confidence || 0,
      });

      // Update coordination state for enhanced state structure
      updates.coordination = {
        ...state.coordination,
        currentPhase: agentName === "intent" ? "understanding" : 
                     agentName === "workflow" ? "generation" :
                     agentName === "refinement" ? "refinement" :
                     agentName === "validation" ? "validation" : "completed",
        activeAgents: new Set([agentName]),
        agentProgress: {
          ...state.coordination?.agentProgress,
          [agentName]: {
            status: "active",
            startTime: new Date().toISOString(),
            progress: 0,
          },
        },
      };
    } else {
      // Default routing based on state analysis
      // Check if this is a refinement request
      const userMessage = lastMessage.content?.toString() || "";
      const isRefinementRequest = detectRefinementIntent(userMessage, state);
      
      if (!state.understanding?.intent || state.understanding.confidence < 0.7) {
        updates.coordination = {
          ...state.coordination,
          currentPhase: "understanding",
          activeAgents: new Set(["intent"]),
        };
      } else if (isRefinementRequest && state.workflow?.drafts && state.workflow.drafts.length > 0) {
        // Route to refinement if user is requesting changes to existing workflow
        updates.coordination = {
          ...state.coordination,
          currentPhase: "refinement",
          activeAgents: new Set(["refinement"]),
        };
      } else if (!state.workflow?.drafts || state.workflow.drafts.length === 0) {
        updates.coordination = {
          ...state.coordination,
          currentPhase: "generation",
          activeAgents: new Set(["workflow"]),
        };
      } else if (!state.coordination?.completedAgents?.has("validation")) {
        updates.coordination = {
          ...state.coordination,
          currentPhase: "validation",
          activeAgents: new Set(["validation"]),
        };
      } else {
        // Deployment disabled for preprod - mark as complete after validation
        updates.coordination = {
          ...state.coordination,
          currentPhase: "completed",
          activeAgents: new Set(),
        };
      }
    }

    if (progressAssessment) {
      const { phase, percentage, remainingTasks } = progressAssessment.args;
      // Update coordination progress tracking
      if (updates.coordination) {
        updates.coordination.agentProgress = {
          ...updates.coordination.agentProgress,
          supervisor: {
            status: "completed",
            endTime: new Date().toISOString(),
            progress: percentage,
            output: { phase, remainingTasks },
          },
        };
      }
    }

    return updates;
  } catch (error) {
    log.error("Supervisor decision error", {
      sessionId: state.metadata.sessionId,
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      errorRecovery: {
        ...state.errorRecovery,
        errors: [
          ...(state.errorRecovery?.errors || []),
          {
            timestamp: new Date().toISOString(),
            agent: "supervisor",
            error: error instanceof Error ? error.message : String(error),
            recovered: false,
          },
        ],
      },
      coordination: {
        ...state.coordination,
        currentPhase: "initialization",
        activeAgents: new Set(["intent"]),
      },
    };
  }
}, {
  name: "supervisor_decision",
  run_type: "agent",
  tags: ["supervisor", "routing"],
})

/**
 * Conditional routing function based on supervisor decision
 */
function routeBasedOnDecision(state: ConversationState): string {
  const step = state.currentStep;

  // Check for terminal conditions
  if (state.errorCount > 3) {
    log.warn("Too many errors, routing to error handler", {
      sessionId: state.metadata.sessionId,
      errorCount: state.errorCount,
    });
    return "error_handler";
  }

  // Deployment step disabled for preprod
  // Workflows are validated and ready to use after validation
  // Route deployment to complete since agent is disabled
  if (step === "deployment") {
    log.info("Deployment step skipped for preprod, marking as complete", {
      sessionId: state.metadata.sessionId,
    });
    return END;
  }

  if (state.streamComplete) {
    log.info("Stream complete, ending workflow", {
      sessionId: state.metadata.sessionId,
    });
    return END;
  }

  // Route to appropriate agent based on step
  const routeMap: Record<string, string> = {
    intent: "intent_agent",
    workflow: "workflow_agent",
    refinement: "refinement_agent",
    validation: "validation_agent",
    deployment: "deployment_agent",
    error_recovery: "error_handler",
    complete: END,
  };

  const route = routeMap[step] || "supervisor";

  log.debug("Routing decision", {
    sessionId: state.metadata.sessionId,
    currentStep: step,
    route,
  });

  return route;
}

/**
 * Build the supervisor graph with all agents
 */
export function buildSupervisorGraph() {
  const workflow = new StateGraph(ConversationStateAnnotation)
    // Add nodes
    .addNode("supervisor", supervisorDecision)
    .addNode("intent_agent", intentAgentNode)
    .addNode("workflow_agent", workflowAgentNode)
    .addNode("refinement_agent", refinementAgentNode)
    .addNode("validation_agent", validationAgentNode)
    // .addNode("deployment_agent", deploymentAgentNode) // Disabled for preprod
    .addNode("error_handler", errorHandlerNode)

    // Add edges
    .addEdge(START, "supervisor")
    .addConditionalEdges("supervisor", routeBasedOnDecision, {
      intent_agent: "intent_agent",
      workflow_agent: "workflow_agent",
      refinement_agent: "refinement_agent",
      validation_agent: "validation_agent",
      // deployment_agent: "deployment_agent", // Disabled for preprod
      error_handler: "error_handler",
      [END]: END,
    })

    // Agent edges back to supervisor for coordination
    .addEdge("intent_agent", "supervisor")
    .addEdge("workflow_agent", "supervisor")
    .addEdge("refinement_agent", "supervisor")
    .addEdge("validation_agent", "supervisor")

    // Terminal edges
    // .addEdge("deployment_agent", END) // Disabled for preprod
    .addEdge("error_handler", "supervisor");

  // Compile with checkpointing and interrupts
  return workflow.compile({
    checkpointer: createHybridCheckpointer(),
    // interruptBefore: ["deployment_agent"], // Disabled for preprod
    interruptAfter: ["error_handler"], // Human intervention after errors
  });
}

/**
 * Helper function to analyze user message for routing hints
 */
export function analyzeMessageForRouting(message: string): {
  suggestedAgent: string;
  confidence: number;
  keywords: string[];
} {
  const messageLower = message.toLowerCase();

  // Intent-related keywords
  if (
    messageLower.includes("create") ||
    messageLower.includes("build") ||
    messageLower.includes("generate") ||
    messageLower.includes("make")
  ) {
    return {
      suggestedAgent: "workflow",
      confidence: 0.8,
      keywords: ["create", "build", "generate"],
    };
  }

  // Refinement keywords
  if (
    messageLower.includes("change") ||
    messageLower.includes("modify") ||
    messageLower.includes("update") ||
    messageLower.includes("refine") ||
    messageLower.includes("add") ||
    messageLower.includes("remove")
  ) {
    return {
      suggestedAgent: "refinement",
      confidence: 0.85,
      keywords: ["change", "modify", "update"],
    };
  }

  // Validation keywords
  if (
    messageLower.includes("check") ||
    messageLower.includes("validate") ||
    messageLower.includes("verify") ||
    messageLower.includes("test")
  ) {
    return {
      suggestedAgent: "validation",
      confidence: 0.9,
      keywords: ["check", "validate", "verify"],
    };
  }

  // Deployment keywords
  // if (
  //   messageLower.includes("deploy") ||
  //   messageLower.includes("launch") ||
  //   messageLower.includes("publish") ||
  //   messageLower.includes("activate")
  // ) {
  //   return {
  //     suggestedAgent: "deployment",
  //     confidence: 0.95,
  //     keywords: ["deploy", "launch", "publish"],
  //   };
  // }

  // Default to intent analysis
  return {
    suggestedAgent: "intent",
    confidence: 0.6,
    keywords: [],
  };
}
