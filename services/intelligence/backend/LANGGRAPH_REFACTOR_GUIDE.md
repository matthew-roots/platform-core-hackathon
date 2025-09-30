# LangGraph Intelligence Service Refactoring Implementation Guide

## Implementation Overview

This guide provides a complete implementation plan for refactoring the intelligence service from the current monolithic implementation to a modern, hierarchical multi-agent architecture using LangGraph with proper state management, streaming, and resilience patterns.

### Architecture Translation

The refactored service will transform:

- **From**: Monolithic 2000+ line conversation-graph.ts with complex state management
- **To**: Hierarchical multi-agent system with supervisor pattern, specialized agents, and distributed state management

### Component Mapping

| Current Component               | New LangGraph Component       | Purpose                               |
| ------------------------------- | ----------------------------- | ------------------------------------- |
| conversation-graph.ts           | SupervisorGraph + AgentGraphs | Orchestration and agent coordination  |
| enhanced-streaming-node.ts      | StreamingManager + SSEAdapter | Real-time streaming with backpressure |
| streaming-workflow-generator.ts | WorkflowAgent                 | Progressive workflow generation       |
| redis-checkpointer.ts           | HybridCheckpointer            | PostgreSQL + Redis state management   |
| intent-parser.ts                | IntentAgent                   | Intent extraction and analysis        |

## Detailed Code Implementation

### 1. Core State Management with Annotations

```typescript
// services/intelligence/backend/core/state/conversation-state.ts
import {
  Annotation,
  StateGraph,
  MessagesAnnotation,
} from "@langchain/langgraph";
import { BaseMessage, HumanMessage, AIMessage } from "@langchain/core/messages";
import { z } from "zod";

// Define state schema with Zod for validation
const WorkflowDraftSchema = z.object({
  version: z.number(),
  generatedAt: z.string(),
  triggerMessage: z.string(),
  specification: z.record(z.any()),
  changes: z.array(z.string()).optional(),
  refinementNotes: z.string().optional(),
});

const ConversationMetadataSchema = z.object({
  sessionId: z.string(),
  userId: z.string(),
  organizationId: z.string(),
  requestId: z.string(),
  startTime: z.number(),
  lastUpdateTime: z.number(),
});

// Create annotated state with reducers
export const ConversationStateAnnotation = Annotation.Root({
  // Messages with built-in reducer for appending
  messages: MessagesAnnotation,

  // Core workflow state
  currentStep: Annotation<string>({
    reducer: (curr, next) => next || curr,
    default: () => "initialization",
  }),

  intent: Annotation<string | undefined>({
    reducer: (curr, next) => next || curr,
  }),

  confidence: Annotation<number>({
    reducer: (curr, next) => Math.max(curr || 0, next || 0),
    default: () => 0,
  }),

  // Workflow management with version tracking
  workflowDrafts: Annotation<Array<z.infer<typeof WorkflowDraftSchema>>>({
    reducer: (curr = [], next) => {
      if (!next || next.length === 0) return curr;
      // Merge new drafts while preserving order
      const merged = [...curr];
      for (const draft of next) {
        const existingIndex = merged.findIndex(
          (d) => d.version === draft.version,
        );
        if (existingIndex >= 0) {
          merged[existingIndex] = draft;
        } else {
          merged.push(draft);
        }
      }
      return merged.sort((a, b) => a.version - b.version);
    },
    default: () => [],
  }),

  currentWorkflowVersion: Annotation<number>({
    reducer: (curr, next) => next ?? curr,
    default: () => 0,
  }),

  // Entity extraction and requirements
  entities: Annotation<Record<string, any>>({
    reducer: (curr = {}, next) => ({ ...curr, ...next }),
    default: () => ({}),
  }),

  requirements: Annotation<Record<string, any>>({
    reducer: (curr = {}, next) => ({ ...curr, ...next }),
    default: () => ({}),
  }),

  // Progress tracking
  progress: Annotation<{
    completionPercentage: number;
    currentPhase: string;
    remainingTasks: number;
  }>({
    reducer: (curr, next) => next || curr,
    default: () => ({
      completionPercentage: 0,
      currentPhase: "initialization",
      remainingTasks: 0,
    }),
  }),

  // Metadata
  metadata: Annotation<z.infer<typeof ConversationMetadataSchema>>({
    reducer: (curr, next) => ({ ...curr, ...next }),
  }),

  // Error handling
  errorCount: Annotation<number>({
    reducer: (curr, next) => (curr || 0) + (next || 0),
    default: () => 0,
  }),

  retryCount: Annotation<number>({
    reducer: (curr, next) => (curr || 0) + (next || 0),
    default: () => 0,
  }),

  // Control flags
  readyToDeploy: Annotation<boolean>({
    reducer: (curr, next) => next ?? curr,
    default: () => false,
  }),

  streaming: Annotation<boolean>({
    reducer: (curr, next) => next ?? curr,
    default: () => false,
  }),

  // Agent coordination
  activeAgents: Annotation<string[]>({
    reducer: (curr = [], next) => Array.from(new Set([...curr, ...next])),
    default: () => [],
  }),

  agentResults: Annotation<Record<string, any>>({
    reducer: (curr = {}, next) => ({ ...curr, ...next }),
    default: () => ({}),
  }),
});

export type ConversationState = typeof ConversationStateAnnotation.State;
```

### 2. Supervisor Agent with Conditional Routing

```typescript
// services/intelligence/backend/core/agents/supervisor-agent.ts
import { StateGraph, END, START } from "@langchain/langgraph";
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { RunnableConfig } from "@langchain/core/runnables";
import {
  ConversationStateAnnotation,
  ConversationState,
} from "../state/conversation-state";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import log from "encore.dev/log";

// Define supervisor tools for agent coordination
const routeToAgentTool = tool(
  async ({ agentName, task }: { agentName: string; task: string }) => {
    return { agent: agentName, task };
  },
  {
    name: "route_to_agent",
    description: "Route a task to a specialized agent",
    schema: z.object({
      agentName: z.enum([
        "intent",
        "workflow",
        "refinement",
        "validation",
        "deployment",
      ]),
      task: z.string(),
    }),
  },
);

// Supervisor decision node
async function supervisorDecision(
  state: ConversationState,
  config?: RunnableConfig,
): Promise<Partial<ConversationState>> {
  const llm = new ChatOpenAI({
    model: "gpt-4-turbo",
    temperature: 0.1,
    streaming: false,
  }).bindTools([routeToAgentTool]);

  const systemPrompt =
    new SystemMessage(`You are a supervisor agent coordinating the workflow generation process.
  
  Current state:
  - Step: ${state.currentStep}
  - Intent: ${state.intent || "not determined"}
  - Confidence: ${state.confidence}
  - Has workflow drafts: ${state.workflowDrafts.length > 0}
  - Error count: ${state.errorCount}
  
  Based on the current state and the user's latest message, decide which agent should handle the next step:
  - intent: For understanding user intent and extracting requirements
  - workflow: For generating new workflow specifications
  - refinement: For refining existing workflow drafts
  - validation: For validating workflow specifications
  - deployment: For preparing workflows for deployment
  
  Choose the most appropriate agent and provide a clear task description.`);

  const lastMessage = state.messages[state.messages.length - 1];

  try {
    const response = await llm.invoke([systemPrompt, lastMessage], config);

    // Extract tool calls
    const toolCalls = response.tool_calls || [];
    const routingDecision = toolCalls.find(
      (tc) => tc.name === "route_to_agent",
    );

    if (routingDecision) {
      const { agentName, task } = routingDecision.args;

      log.info("Supervisor routing decision", {
        sessionId: state.metadata.sessionId,
        fromStep: state.currentStep,
        toAgent: agentName,
        task,
      });

      return {
        currentStep: agentName,
        activeAgents: [agentName],
        metadata: {
          ...state.metadata,
          lastUpdateTime: Date.now(),
        },
      };
    }

    // Default routing based on state
    if (!state.intent) {
      return { currentStep: "intent", activeAgents: ["intent"] };
    } else if (state.workflowDrafts.length === 0) {
      return { currentStep: "workflow", activeAgents: ["workflow"] };
    } else if (state.errorCount > 0) {
      return { currentStep: "refinement", activeAgents: ["refinement"] };
    } else {
      return { currentStep: "validation", activeAgents: ["validation"] };
    }
  } catch (error) {
    log.error("Supervisor decision error", {
      sessionId: state.metadata.sessionId,
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      errorCount: 1,
      currentStep: "error_recovery",
    };
  }
}

// Conditional routing function
function routeBasedOnDecision(state: ConversationState): string {
  const step = state.currentStep;

  // Check for terminal conditions
  if (state.errorCount > 3) {
    return "error_handler";
  }

  if (state.readyToDeploy) {
    return "deployment";
  }

  // Route to appropriate agent
  switch (step) {
    case "intent":
      return "intent_agent";
    case "workflow":
      return "workflow_agent";
    case "refinement":
      return "refinement_agent";
    case "validation":
      return "validation_agent";
    case "deployment":
      return "deployment_agent";
    case "error_recovery":
      return "error_handler";
    default:
      return "supervisor";
  }
}

// Build supervisor graph
export function buildSupervisorGraph() {
  const workflow = new StateGraph(ConversationStateAnnotation)
    .addNode("supervisor", supervisorDecision)
    .addNode("intent_agent", intentAgentNode)
    .addNode("workflow_agent", workflowAgentNode)
    .addNode("refinement_agent", refinementAgentNode)
    .addNode("validation_agent", validationAgentNode)
    .addNode("deployment_agent", deploymentAgentNode)
    .addNode("error_handler", errorHandlerNode)
    .addEdge(START, "supervisor")
    .addConditionalEdges("supervisor", routeBasedOnDecision)
    .addEdge("intent_agent", "supervisor")
    .addEdge("workflow_agent", "supervisor")
    .addEdge("refinement_agent", "supervisor")
    .addEdge("validation_agent", "supervisor")
    .addEdge("deployment_agent", END)
    .addEdge("error_handler", "supervisor");

  return workflow.compile({
    checkpointer: createHybridCheckpointer(),
    interruptBefore: ["deployment_agent"], // Human approval before deployment
    interruptAfter: ["error_handler"], // Human intervention after errors
  });
}

// Agent node implementations (example for intent agent)
async function intentAgentNode(
  state: ConversationState,
  config?: RunnableConfig,
): Promise<Partial<ConversationState>> {
  const llm = new ChatOpenAI({
    model: "gpt-4-turbo",
    temperature: 0.3,
    streaming: state.streaming,
  });

  const systemPrompt =
    new SystemMessage(`Extract the user's intent and requirements from their message.
  Identify:
  1. Primary intent (create_workflow, refine_workflow, ask_question, etc.)
  2. Key entities (workflow type, data sources, processing steps)
  3. Requirements (performance, security, compliance)
  4. Confidence level (0-1)
  
  Be thorough but concise.`);

  const lastMessage = state.messages[state.messages.length - 1];

  try {
    const response = await llm.invoke([systemPrompt, lastMessage], config);

    // Parse response and extract structured data
    const content = response.content.toString();
    const intent = extractIntent(content);
    const entities = extractEntities(content);
    const requirements = extractRequirements(content);
    const confidence = calculateConfidence(content);

    return {
      intent,
      entities,
      requirements,
      confidence,
      progress: {
        completionPercentage: 20,
        currentPhase: "requirements_gathered",
        remainingTasks: 4,
      },
      agentResults: {
        intent: { intent, entities, requirements, confidence },
      },
    };
  } catch (error) {
    log.error("Intent agent error", {
      sessionId: state.metadata.sessionId,
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      errorCount: 1,
      currentStep: "error_recovery",
    };
  }
}

// Helper functions for intent extraction
function extractIntent(content: string): string {
  // Implementation for intent extraction
  const intents = [
    "create_workflow",
    "refine_workflow",
    "ask_question",
    "deploy_workflow",
  ];
  // ... extraction logic
  return "create_workflow";
}

function extractEntities(content: string): Record<string, any> {
  // Implementation for entity extraction
  return {};
}

function extractRequirements(content: string): Record<string, any> {
  // Implementation for requirements extraction
  return {};
}

function calculateConfidence(content: string): number {
  // Implementation for confidence calculation
  return 0.85;
}
```

### 3. Streaming Manager with SSE

```typescript
// services/intelligence/backend/core/streaming/streaming-manager.ts
import { Readable, Transform } from "stream";
import { EventEmitter } from "events";
import { ConversationState } from "../state/conversation-state";
import { createClient } from "redis";
import log from "encore.dev/log";

export interface StreamChunk {
  id: string;
  type: "text" | "workflow" | "metadata" | "error" | "control";
  data: any;
  timestamp: number;
  sequence: number;
}

export class StreamingManager extends EventEmitter {
  private redisClient: ReturnType<typeof createClient> | null = null;
  private bufferHighWaterMark = 16384; // 16KB
  private backpressureThreshold = 100; // Max queued chunks
  private chunkQueue: StreamChunk[] = [];
  private sequence = 0;
  private paused = false;

  constructor(private sessionId: string) {
    super();
    this.initializeRedis();
  }

  private async initializeRedis() {
    try {
      this.redisClient = createClient({
        url: process.env.REDIS_URL || "redis://localhost:6379",
      });

      await this.redisClient.connect();

      // Subscribe to session channel for distributed streaming
      await this.redisClient.subscribe(
        `stream:${this.sessionId}`,
        (message) => {
          const chunk = JSON.parse(message) as StreamChunk;
          this.handleIncomingChunk(chunk);
        },
      );
    } catch (error) {
      log.warn("Redis connection failed, using in-memory streaming", {
        sessionId: this.sessionId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private handleIncomingChunk(chunk: StreamChunk) {
    // Handle backpressure
    if (this.chunkQueue.length >= this.backpressureThreshold) {
      this.paused = true;
      this.emit("backpressure", { queueSize: this.chunkQueue.length });
      return;
    }

    this.chunkQueue.push(chunk);
    this.emit("chunk", chunk);

    // Resume if we were paused and queue is manageable
    if (
      this.paused &&
      this.chunkQueue.length < this.backpressureThreshold / 2
    ) {
      this.paused = false;
      this.emit("resume");
    }
  }

  public async *streamToSSE(): AsyncIterableIterator<string> {
    const encoder = new TextEncoder();

    try {
      // Send initial connection event
      yield `event: connected\ndata: ${JSON.stringify({
        sessionId: this.sessionId,
      })}\n\n`;

      // Stream chunks as they arrive
      while (true) {
        if (this.chunkQueue.length > 0) {
          const chunk = this.chunkQueue.shift()!;

          // Format as SSE
          const event = this.formatSSEEvent(chunk);
          yield event;

          // Check for stream completion
          if (chunk.type === "control" && chunk.data.action === "complete") {
            break;
          }
        } else {
          // Wait for new chunks
          await new Promise((resolve) => {
            this.once("chunk", resolve);
          });
        }
      }
    } finally {
      await this.cleanup();
    }
  }

  private formatSSEEvent(chunk: StreamChunk): string {
    const event = chunk.type === "error" ? "error" : "message";
    const data = JSON.stringify({
      id: chunk.id,
      type: chunk.type,
      data: chunk.data,
      timestamp: chunk.timestamp,
      sequence: chunk.sequence,
    });

    return `event: ${event}\nid: ${chunk.id}\ndata: ${data}\n\n`;
  }

  public async sendChunk(type: StreamChunk["type"], data: any) {
    const chunk: StreamChunk = {
      id: `${this.sessionId}-${Date.now()}-${this.sequence}`,
      type,
      data,
      timestamp: Date.now(),
      sequence: this.sequence++,
    };

    // Publish to Redis for distributed streaming
    if (this.redisClient) {
      await this.redisClient.publish(
        `stream:${this.sessionId}`,
        JSON.stringify(chunk),
      );
    }

    // Also handle locally
    this.handleIncomingChunk(chunk);
  }

  public createTransformStream(): Transform {
    return new Transform({
      objectMode: true,
      highWaterMark: this.bufferHighWaterMark,

      transform: async (chunk: any, encoding, callback) => {
        try {
          // Transform LangGraph updates to stream chunks
          if (chunk.type === "text") {
            await this.sendChunk("text", { content: chunk.content });
          } else if (chunk.type === "workflow") {
            await this.sendChunk("workflow", chunk.data);
          } else if (chunk.type === "metadata") {
            await this.sendChunk("metadata", chunk.data);
          }

          callback(null, chunk);
        } catch (error) {
          callback(error as Error);
        }
      },
    });
  }

  private async cleanup() {
    if (this.redisClient) {
      await this.redisClient.unsubscribe(`stream:${this.sessionId}`);
      await this.redisClient.disconnect();
    }
    this.removeAllListeners();
    this.chunkQueue = [];
  }
}

// SSE adapter for HTTP responses
export class SSEAdapter {
  private encoder = new TextEncoder();

  constructor(private streamingManager: StreamingManager) {}

  async *generateSSEStream(): AsyncIterableIterator<Uint8Array> {
    // Set up SSE headers
    yield this.encoder.encode(
      "HTTP/1.1 200 OK\r\n" +
        "Content-Type: text/event-stream\r\n" +
        "Cache-Control: no-cache\r\n" +
        "Connection: keep-alive\r\n" +
        "X-Accel-Buffering: no\r\n" +
        "\r\n",
    );

    // Stream events
    for await (const event of this.streamingManager.streamToSSE()) {
      yield this.encoder.encode(event);
    }
  }

  createReadableStream(): ReadableStream<Uint8Array> {
    const generator = this.generateSSEStream();

    return new ReadableStream({
      async pull(controller) {
        try {
          const { value, done } = await generator.next();

          if (done) {
            controller.close();
          } else {
            controller.enqueue(value);
          }
        } catch (error) {
          controller.error(error);
        }
      },

      cancel() {
        // Cleanup on cancellation
        generator.return?.();
      },
    });
  }
}
```

### 4. Tool Integration Patterns

```typescript
// services/intelligence/backend/core/tools/workflow-tools.ts
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { InjectedState, Command } from "@langchain/langgraph";
import type { ConversationState } from "../state/conversation-state";

// Tool for validating workflow specifications
export const validateWorkflowTool = tool(
  async ({ specification }: { specification: any }) => {
    try {
      // Call workflow validation service
      const response = await fetch("http://localhost:4000/workflow/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": process.env.PLATFORM_API_KEY!,
        },
        body: JSON.stringify({
          organizationId: "system",
          specification,
        }),
      });

      const result = await response.json();
      return {
        valid: result.valid,
        errors: result.errors || [],
        warnings: result.warnings || [],
      };
    } catch (error) {
      return {
        valid: false,
        errors: [error instanceof Error ? error.message : String(error)],
        warnings: [],
      };
    }
  },
  {
    name: "validate_workflow",
    description: "Validate a Serverless Workflow specification",
    schema: z.object({
      specification: z.record(z.any()),
    }),
  },
);

// Tool for simulating workflow execution
export const simulateWorkflowTool = tool(
  async ({
    workflowId,
    sampleData,
    state,
  }: {
    workflowId: string;
    sampleData: any;
    state: ConversationState;
  }) => {
    try {
      const response = await fetch("http://localhost:4000/workflow/simulate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": process.env.PLATFORM_API_KEY!,
        },
        body: JSON.stringify({
          workflowId,
          sampleData,
          organizationId: state.metadata.organizationId,
        }),
      });

      const result = await response.json();

      // Update state with simulation results
      return Command({
        update: {
          agentResults: {
            simulation: result,
          },
        },
      });
    } catch (error) {
      return Command({
        update: {
          errorCount: 1,
          agentResults: {
            simulation: {
              error: error instanceof Error ? error.message : String(error),
            },
          },
        },
      });
    }
  },
  {
    name: "simulate_workflow",
    description: "Simulate workflow execution with sample data",
    schema: z.object({
      workflowId: z.string(),
      sampleData: z.record(z.any()),
      state: z.any().describe("Injected state"),
    }),
  },
);

// Tool for deploying workflows
export const deployWorkflowTool = tool(
  async ({
    specification,
    metadata,
    state,
  }: {
    specification: any;
    metadata: any;
    state: ConversationState;
  }) => {
    try {
      // Create workflow in database
      const createResponse = await fetch(
        "http://localhost:4000/workflow/create",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-API-Key": process.env.PLATFORM_API_KEY!,
          },
          body: JSON.stringify({
            name: specification.name,
            specification,
            metadata,
            organizationId: state.metadata.organizationId,
            userId: state.metadata.userId,
          }),
        },
      );

      const workflow = await createResponse.json();

      // Deploy to Temporal
      const deployResponse = await fetch("http://localhost:8001/deploy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          workflowId: workflow.id,
          specification,
        }),
      });

      const deployment = await deployResponse.json();

      return Command({
        update: {
          readyToDeploy: false,
          agentResults: {
            deployment: {
              workflowId: workflow.id,
              deploymentId: deployment.id,
              status: "deployed",
            },
          },
        },
      });
    } catch (error) {
      return Command({
        update: {
          errorCount: 1,
          agentResults: {
            deployment: {
              error: error instanceof Error ? error.message : String(error),
              status: "failed",
            },
          },
        },
      });
    }
  },
  {
    name: "deploy_workflow",
    description: "Deploy a workflow to the platform",
    schema: z.object({
      specification: z.record(z.any()),
      metadata: z.record(z.any()),
      state: z.any().describe("Injected state"),
    }),
  },
);

// Create tool node with all workflow tools
import { ToolNode } from "@langchain/langgraph/prebuilt";

export const workflowToolNode = new ToolNode([
  validateWorkflowTool,
  simulateWorkflowTool,
  deployWorkflowTool,
]);
```

### 5. Error Handling with Resilience

```typescript
// services/intelligence/backend/core/resilience/error-handler.ts
import { ConversationState } from "../state/conversation-state";
import { RunnableConfig } from "@langchain/core/runnables";
import log from "encore.dev/log";

export interface ErrorContext {
  error: Error;
  state: ConversationState;
  retryCount: number;
  lastAttempt: number;
}

export class CircuitBreaker {
  private failures = 0;
  private lastFailureTime = 0;
  private state: "closed" | "open" | "half-open" = "closed";

  constructor(
    private threshold = 3,
    private timeout = 60000, // 1 minute
    private resetTimeout = 120000, // 2 minutes
  ) {}

  async execute<T>(
    fn: () => Promise<T>,
    fallback?: () => Promise<T>,
  ): Promise<T> {
    // Check circuit state
    if (this.state === "open") {
      const elapsed = Date.now() - this.lastFailureTime;

      if (elapsed > this.resetTimeout) {
        this.state = "half-open";
        this.failures = 0;
      } else if (fallback) {
        log.warn("Circuit breaker open, using fallback");
        return fallback();
      } else {
        throw new Error("Circuit breaker is open");
      }
    }

    try {
      const result = await fn();

      // Reset on success
      if (this.state === "half-open") {
        this.state = "closed";
        this.failures = 0;
      }

      return result;
    } catch (error) {
      this.failures++;
      this.lastFailureTime = Date.now();

      if (this.failures >= this.threshold) {
        this.state = "open";
        log.error("Circuit breaker opened", {
          failures: this.failures,
          threshold: this.threshold,
        });
      }

      throw error;
    }
  }

  getState() {
    return {
      state: this.state,
      failures: this.failures,
      lastFailureTime: this.lastFailureTime,
    };
  }
}

// Exponential backoff retry strategy
export class RetryStrategy {
  constructor(
    private maxRetries = 3,
    private baseDelay = 1000,
    private maxDelay = 30000,
    private factor = 2,
  ) {}

  async execute<T>(
    fn: () => Promise<T>,
    onRetry?: (attempt: number, error: Error) => void,
  ): Promise<T> {
    let lastError: Error;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;

        if (attempt < this.maxRetries) {
          const delay = Math.min(
            this.baseDelay * Math.pow(this.factor, attempt),
            this.maxDelay,
          );

          if (onRetry) {
            onRetry(attempt + 1, lastError);
          }

          log.info("Retrying after delay", {
            attempt: attempt + 1,
            delay,
            error: lastError.message,
          });

          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError!;
  }
}

// Error recovery node for the graph
export async function errorHandlerNode(
  state: ConversationState,
  config?: RunnableConfig,
): Promise<Partial<ConversationState>> {
  const errorContext: ErrorContext = {
    error: new Error("Processing error"),
    state,
    retryCount: state.retryCount,
    lastAttempt: Date.now(),
  };

  log.error("Error handler invoked", {
    sessionId: state.metadata.sessionId,
    errorCount: state.errorCount,
    retryCount: state.retryCount,
    currentStep: state.currentStep,
  });

  // Determine recovery strategy based on error type and count
  if (state.errorCount <= 2) {
    // Retry with the previous step
    return {
      retryCount: state.retryCount + 1,
      currentStep: determinePreviousStep(state),
      messages: [
        ...state.messages,
        new SystemMessage("Retrying after error. Please wait..."),
      ],
    };
  } else if (state.errorCount <= 4) {
    // Fallback to simpler approach
    return {
      currentStep: "fallback_generation",
      messages: [
        ...state.messages,
        new SystemMessage("Switching to simplified workflow generation..."),
      ],
    };
  } else {
    // Give up and request human intervention
    return {
      currentStep: "human_intervention_required",
      readyToDeploy: false,
      messages: [
        ...state.messages,
        new SystemMessage(
          "I encountered multiple errors and need human assistance. " +
            "Please try rephrasing your request or contact support.",
        ),
      ],
    };
  }
}

function determinePreviousStep(state: ConversationState): string {
  const steps = ["intent", "workflow", "refinement", "validation"];
  const currentIndex = steps.indexOf(state.currentStep);

  if (currentIndex > 0) {
    return steps[currentIndex - 1];
  }

  return "intent";
}

// Fallback generation for simple workflows
export async function fallbackGenerationNode(
  state: ConversationState,
  config?: RunnableConfig,
): Promise<Partial<ConversationState>> {
  // Generate a simplified workflow template
  const template = {
    specVersion: "1.0.0",
    id: `fallback-workflow-${Date.now()}`,
    name: "Simplified Workflow",
    description: "A basic workflow generated as fallback",
    start: "Initialize",
    states: [
      {
        name: "Initialize",
        type: "operation",
        actionMode: "sequential",
        actions: [
          {
            name: "log",
            functionRef: {
              refName: "logFunction",
              arguments: {
                message: "Workflow started",
              },
            },
          },
        ],
        end: true,
      },
    ],
    functions: [
      {
        name: "logFunction",
        operation: "http://example.com/log",
      },
    ],
  };

  return {
    workflowDrafts: [
      {
        version: state.currentWorkflowVersion + 1,
        generatedAt: new Date().toISOString(),
        triggerMessage: "Fallback generation",
        specification: template,
        refinementNotes: "Simplified template due to processing errors",
      },
    ],
    currentWorkflowVersion: state.currentWorkflowVersion + 1,
    currentStep: "validation",
    errorCount: 0, // Reset error count
    messages: [
      ...state.messages,
      new AIMessage(
        "I've generated a simplified workflow template. " +
          "You can refine it by providing more specific requirements.",
      ),
    ],
  };
}
```

## Step-by-Step Refactoring Plan

### Phase 1: State Management Migration (Week 1)

1. **Create new state definitions** using Annotations
2. **Implement state migration utilities** to convert existing state
3. **Update checkpointers** to work with new state structure
4. **Test state persistence** with PostgreSQL and Redis

```typescript
// Migration utility example
export async function migrateExistingState(
  oldState: any,
): Promise<ConversationState> {
  return {
    messages: oldState.messages || [],
    currentStep: oldState.currentStep || "initialization",
    intent: oldState.intent,
    confidence: oldState.confidence || 0,
    workflowDrafts: oldState.workflowDrafts || [],
    currentWorkflowVersion: oldState.currentWorkflowVersion || 0,
    entities: oldState.entities || {},
    requirements: oldState.requirements || {},
    progress: oldState.progress || {
      completionPercentage: 0,
      currentPhase: "initialization",
      remainingTasks: 0,
    },
    metadata: {
      sessionId: oldState.sessionId,
      userId: oldState.userId,
      organizationId: oldState.organizationId,
      requestId: oldState.requestId || crypto.randomUUID(),
      startTime: oldState.startTime || Date.now(),
      lastUpdateTime: Date.now(),
    },
    errorCount: oldState.errorCount || 0,
    retryCount: oldState.retryCount || 0,
    readyToDeploy: oldState.readyToDeploy || false,
    streaming: oldState.streaming || false,
    activeAgents: [],
    agentResults: {},
  };
}
```

### Phase 2: Agent Implementation (Week 2)

1. **Implement supervisor agent** with routing logic
2. **Create specialized agents** (intent, workflow, refinement, validation)
3. **Build tool nodes** for workflow operations
4. **Test agent coordination** with mock scenarios

### Phase 3: Streaming Infrastructure (Week 3)

1. **Implement StreamingManager** with Redis pub/sub
2. **Create SSE adapter** for HTTP streaming
3. **Update API endpoints** to use new streaming
4. **Test backpressure handling** and performance

### Phase 4: Production Hardening (Week 4)

1. **Implement circuit breakers** and retry strategies
2. **Add comprehensive monitoring** with OpenTelemetry
3. **Create performance benchmarks**
4. **Deploy to staging** and test at scale

## Performance Optimizations

### 1. Efficient Streaming with Backpressure

```typescript
// Implement adaptive buffering based on client consumption rate
export class AdaptiveStreamBuffer {
  private buffer: any[] = [];
  private highWaterMark = 100;
  private lowWaterMark = 20;
  private paused = false;
  private consumptionRate = 0;
  private lastConsumptionTime = Date.now();

  async add(item: any): Promise<void> {
    if (this.buffer.length >= this.highWaterMark) {
      this.paused = true;
      await this.waitForDrain();
    }

    this.buffer.push(item);
  }

  async *consume(): AsyncIterableIterator<any> {
    while (true) {
      if (this.buffer.length > 0) {
        const item = this.buffer.shift();
        this.updateConsumptionRate();

        if (this.paused && this.buffer.length <= this.lowWaterMark) {
          this.paused = false;
          this.emit("drain");
        }

        yield item;
      } else {
        await this.waitForData();
      }
    }
  }

  private updateConsumptionRate() {
    const now = Date.now();
    const elapsed = now - this.lastConsumptionTime;
    this.consumptionRate = 1000 / elapsed; // items per second
    this.lastConsumptionTime = now;

    // Adjust water marks based on consumption rate
    if (this.consumptionRate > 10) {
      this.highWaterMark = Math.min(200, this.highWaterMark + 10);
    } else if (this.consumptionRate < 5) {
      this.highWaterMark = Math.max(50, this.highWaterMark - 10);
    }

    this.lowWaterMark = Math.floor(this.highWaterMark * 0.2);
  }
}
```

### 2. Parallel Processing Patterns

```typescript
// Parallel agent execution for independent tasks
export async function executeAgentsInParallel(
  state: ConversationState,
  agents: string[],
  config?: RunnableConfig,
): Promise<Partial<ConversationState>> {
  const results = await Promise.allSettled(
    agents.map((agent) => executeAgent(agent, state, config)),
  );

  const successfulResults = results
    .filter((r) => r.status === "fulfilled")
    .map((r) => (r as PromiseFulfilledResult<any>).value);

  const failedResults = results
    .filter((r) => r.status === "rejected")
    .map((r) => (r as PromiseRejectedResult).reason);

  if (failedResults.length > 0) {
    log.error("Some agents failed", {
      failed: failedResults,
      sessionId: state.metadata.sessionId,
    });
  }

  // Merge results
  return successfulResults.reduce((acc, result) => ({ ...acc, ...result }), {});
}
```

### 3. Caching Strategies

```typescript
// Multi-layer caching with TTL and LRU eviction
export class MultiLayerCache {
  private l1Cache = new Map<string, any>(); // In-memory
  private l1MaxSize = 100;
  private l1TTL = 60000; // 1 minute

  constructor(
    private redisClient: any,
    private l2TTL = 3600, // 1 hour
  ) {}

  async get(key: string): Promise<any> {
    // Check L1 cache
    const l1Result = this.l1Cache.get(key);
    if (l1Result && Date.now() - l1Result.timestamp < this.l1TTL) {
      return l1Result.value;
    }

    // Check L2 cache (Redis)
    try {
      const l2Result = await this.redisClient.get(key);
      if (l2Result) {
        const value = JSON.parse(l2Result);
        this.setL1(key, value);
        return value;
      }
    } catch (error) {
      log.warn("L2 cache error", { key, error });
    }

    return null;
  }

  async set(key: string, value: any): Promise<void> {
    // Set in both layers
    this.setL1(key, value);

    try {
      await this.redisClient.setex(key, this.l2TTL, JSON.stringify(value));
    } catch (error) {
      log.warn("L2 cache set error", { key, error });
    }
  }

  private setL1(key: string, value: any) {
    // Implement LRU eviction
    if (this.l1Cache.size >= this.l1MaxSize) {
      const firstKey = this.l1Cache.keys().next().value;
      this.l1Cache.delete(firstKey);
    }

    this.l1Cache.set(key, {
      value,
      timestamp: Date.now(),
    });
  }
}
```

## Testing Approach

### 1. Unit Test Patterns for Nodes

```typescript
// services/intelligence/backend/test/agents/supervisor.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import { supervisorDecision } from "../../core/agents/supervisor-agent";
import { ConversationState } from "../../core/state/conversation-state";
import { HumanMessage } from "@langchain/core/messages";

describe("Supervisor Agent", () => {
  let mockState: ConversationState;

  beforeEach(() => {
    mockState = {
      messages: [new HumanMessage("Create a data processing workflow")],
      currentStep: "initialization",
      intent: undefined,
      confidence: 0,
      workflowDrafts: [],
      currentWorkflowVersion: 0,
      entities: {},
      requirements: {},
      progress: {
        completionPercentage: 0,
        currentPhase: "initialization",
        remainingTasks: 0,
      },
      metadata: {
        sessionId: "test-session",
        userId: "test-user",
        organizationId: "test-organization",
        requestId: "test-request",
        startTime: Date.now(),
        lastUpdateTime: Date.now(),
      },
      errorCount: 0,
      retryCount: 0,
      readyToDeploy: false,
      streaming: false,
      activeAgents: [],
      agentResults: {},
    };
  });

  it("should route to intent agent when intent is unknown", async () => {
    const result = await supervisorDecision(mockState);

    expect(result.currentStep).toBe("intent");
    expect(result.activeAgents).toContain("intent");
  });

  it("should route to workflow agent when intent is known but no drafts exist", async () => {
    mockState.intent = "create_workflow";
    mockState.confidence = 0.9;

    const result = await supervisorDecision(mockState);

    expect(result.currentStep).toBe("workflow");
    expect(result.activeAgents).toContain("workflow");
  });

  it("should route to refinement agent when errors occur", async () => {
    mockState.errorCount = 1;
    mockState.workflowDrafts = [
      {
        version: 1,
        generatedAt: new Date().toISOString(),
        triggerMessage: "test",
        specification: {},
      },
    ];

    const result = await supervisorDecision(mockState);

    expect(result.currentStep).toBe("refinement");
    expect(result.activeAgents).toContain("refinement");
  });
});
```

### 2. Integration Test Setup

```typescript
// services/intelligence/backend/test/integration/workflow-generation.test.ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildSupervisorGraph } from "../../core/agents/supervisor-agent";
import { HumanMessage } from "@langchain/core/messages";
import { MemorySaver } from "@langchain/langgraph";

describe("Workflow Generation Integration", () => {
  let graph: any;
  let checkpointer: MemorySaver;

  beforeAll(() => {
    checkpointer = new MemorySaver();
    graph = buildSupervisorGraph();
  });

  it("should generate complete workflow from user request", async () => {
    const config = {
      configurable: { thread_id: "test-thread-1" },
    };

    const input = {
      messages: [
        new HumanMessage(
          "Create a workflow that processes CSV files and stores them in a database",
        ),
      ],
      metadata: {
        sessionId: "test-session",
        userId: "test-user",
        organizationId: "test-organization",
        requestId: "test-request",
        startTime: Date.now(),
        lastUpdateTime: Date.now(),
      },
    };

    const result = await graph.invoke(input, config);

    expect(result.workflowDrafts).toHaveLength(1);
    expect(result.workflowDrafts[0].specification).toHaveProperty(
      "specVersion",
    );
    expect(result.workflowDrafts[0].specification).toHaveProperty("states");
    expect(result.intent).toBe("create_workflow");
    expect(result.confidence).toBeGreaterThan(0.7);
  });

  it("should refine workflow based on feedback", async () => {
    const config = {
      configurable: { thread_id: "test-thread-2" },
    };

    // First request
    const input1 = {
      messages: [new HumanMessage("Create a simple data processing workflow")],
      metadata: {
        sessionId: "test-session",
        userId: "test-user",
        organizationId: "test-organization",
        requestId: "test-request-1",
        startTime: Date.now(),
        lastUpdateTime: Date.now(),
      },
    };

    const result1 = await graph.invoke(input1, config);
    expect(result1.workflowDrafts).toHaveLength(1);

    // Refinement request
    const input2 = {
      messages: [
        ...result1.messages,
        new HumanMessage("Add error handling and retry logic"),
      ],
    };

    const result2 = await graph.invoke(input2, config);

    expect(result2.workflowDrafts).toHaveLength(2);
    expect(result2.workflowDrafts[1].refinementNotes).toContain(
      "error handling",
    );
    expect(result2.currentWorkflowVersion).toBe(2);
  });
});
```

### 3. Streaming Test Utilities

```typescript
// services/intelligence/backend/test/utils/streaming-test-utils.ts
export class StreamingTestHarness {
  private chunks: any[] = [];
  private errors: Error[] = [];

  async collectStream(
    stream: AsyncIterableIterator<any>,
  ): Promise<{ chunks: any[]; errors: Error[] }> {
    try {
      for await (const chunk of stream) {
        this.chunks.push(chunk);
      }
    } catch (error) {
      this.errors.push(error as Error);
    }

    return {
      chunks: this.chunks,
      errors: this.errors,
    };
  }

  assertStreamingOrder() {
    let lastSequence = -1;

    for (const chunk of this.chunks) {
      expect(chunk.sequence).toBeGreaterThan(lastSequence);
      lastSequence = chunk.sequence;
    }
  }

  assertBackpressure(threshold: number) {
    const delays = [];

    for (let i = 1; i < this.chunks.length; i++) {
      const delay = this.chunks[i].timestamp - this.chunks[i - 1].timestamp;
      delays.push(delay);
    }

    const maxDelay = Math.max(...delays);
    expect(maxDelay).toBeLessThan(threshold);
  }

  getChunksByType(type: string) {
    return this.chunks.filter((c) => c.type === type);
  }
}

// Usage in tests
describe("Streaming Manager", () => {
  it("should handle backpressure correctly", async () => {
    const manager = new StreamingManager("test-session");
    const harness = new StreamingTestHarness();

    // Generate many chunks quickly
    const generator = async function* () {
      for (let i = 0; i < 1000; i++) {
        yield { type: "text", data: `Chunk ${i}` };
      }
    };

    const stream = manager.createTransformStream();
    const result = await harness.collectStream(stream.transform(generator()));

    harness.assertStreamingOrder();
    harness.assertBackpressure(100); // Max 100ms delay
    expect(result.errors).toHaveLength(0);
  });
});
```

## Monitoring and Debugging

### 1. OpenTelemetry Integration

```typescript
// services/intelligence/backend/core/monitoring/telemetry.ts
import { trace, context, SpanStatusCode } from "@opentelemetry/api";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { Resource } from "@opentelemetry/resources";
import { SemanticResourceAttributes } from "@opentelemetry/semantic-conventions";

const tracer = trace.getTracer("intelligence-service", "1.0.0");

export function createTelemetrySDK() {
  const sdk = new NodeSDK({
    resource: new Resource({
      [SemanticResourceAttributes.SERVICE_NAME]: "intelligence-service",
      [SemanticResourceAttributes.SERVICE_VERSION]: "1.0.0",
    }),
    instrumentations: [
      getNodeAutoInstrumentations({
        "@opentelemetry/instrumentation-fs": {
          enabled: false, // Disable to reduce noise
        },
      }),
    ],
  });

  sdk.start();
  return sdk;
}

// Decorator for tracing graph nodes
export function traceNode(nodeName: string) {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor,
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: any[]) {
      const span = tracer.startSpan(`node.${nodeName}`, {
        attributes: {
          "node.name": nodeName,
          "session.id": args[0]?.metadata?.sessionId,
          "user.id": args[0]?.metadata?.userId,
          "organization.id": args[0]?.metadata?.organizationId,
        },
      });

      try {
        const result = await context.with(
          trace.setSpan(context.active(), span),
          () => originalMethod.apply(this, args),
        );

        span.setStatus({ code: SpanStatusCode.OK });
        return result;
      } catch (error) {
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: error instanceof Error ? error.message : String(error),
        });
        span.recordException(error as Error);
        throw error;
      } finally {
        span.end();
      }
    };

    return descriptor;
  };
}

// Usage in nodes
class WorkflowAgent {
  @traceNode("workflow_generation")
  async generateWorkflow(state: ConversationState): Promise<any> {
    // Implementation
  }
}
```

### 2. Debug Logging Patterns

```typescript
// services/intelligence/backend/core/logging/debug-logger.ts
import log from "encore.dev/log";

export class DebugLogger {
  private context: Record<string, any>;

  constructor(private component: string) {
    this.context = { component };
  }

  withContext(context: Record<string, any>) {
    this.context = { ...this.context, ...context };
    return this;
  }

  logStateTransition(
    fromState: string,
    toState: string,
    metadata?: Record<string, any>,
  ) {
    log.debug("State transition", {
      ...this.context,
      transition: {
        from: fromState,
        to: toState,
        timestamp: Date.now(),
      },
      ...metadata,
    });
  }

  logAgentInvocation(
    agentName: string,
    input: any,
    output: any,
    duration: number,
  ) {
    log.debug("Agent invocation", {
      ...this.context,
      agent: {
        name: agentName,
        inputSize: JSON.stringify(input).length,
        outputSize: JSON.stringify(output).length,
        duration,
      },
    });
  }

  logStreamingMetrics(metrics: {
    chunksPerSecond: number;
    bytesPerSecond: number;
    bufferSize: number;
    backpressureEvents: number;
  }) {
    log.debug("Streaming metrics", {
      ...this.context,
      streaming: metrics,
    });
  }

  logCheckpointOperation(
    operation: "save" | "load" | "list",
    threadId: string,
    duration: number,
    success: boolean,
  ) {
    log.debug("Checkpoint operation", {
      ...this.context,
      checkpoint: {
        operation,
        threadId,
        duration,
        success,
      },
    });
  }
}

// Usage
const logger = new DebugLogger("supervisor-agent").withContext({
  sessionId: "test-session",
});

logger.logStateTransition("intent", "workflow", {
  confidence: 0.95,
  intent: "create_workflow",
});
```

### 3. Performance Metrics

```typescript
// services/intelligence/backend/core/metrics/performance-metrics.ts
import { register, Counter, Histogram, Gauge } from "prom-client";

export class PerformanceMetrics {
  private static instance: PerformanceMetrics;

  // Counters
  private nodeExecutions = new Counter({
    name: "intelligence_node_executions_total",
    help: "Total number of node executions",
    labelNames: ["node_name", "status"],
  });

  private streamChunks = new Counter({
    name: "intelligence_stream_chunks_total",
    help: "Total number of stream chunks sent",
    labelNames: ["type"],
  });

  // Histograms
  private nodeLatency = new Histogram({
    name: "intelligence_node_latency_seconds",
    help: "Node execution latency",
    labelNames: ["node_name"],
    buckets: [0.1, 0.5, 1, 2, 5, 10],
  });

  private workflowGenerationTime = new Histogram({
    name: "intelligence_workflow_generation_seconds",
    help: "Time to generate a complete workflow",
    buckets: [1, 5, 10, 30, 60, 120],
  });

  // Gauges
  private activeStreams = new Gauge({
    name: "intelligence_active_streams",
    help: "Number of active streaming connections",
  });

  private checkpointSize = new Gauge({
    name: "intelligence_checkpoint_size_bytes",
    help: "Size of checkpoints in bytes",
    labelNames: ["thread_id"],
  });

  private constructor() {
    register.registerMetric(this.nodeExecutions);
    register.registerMetric(this.streamChunks);
    register.registerMetric(this.nodeLatency);
    register.registerMetric(this.workflowGenerationTime);
    register.registerMetric(this.activeStreams);
    register.registerMetric(this.checkpointSize);
  }

  static getInstance(): PerformanceMetrics {
    if (!this.instance) {
      this.instance = new PerformanceMetrics();
    }
    return this.instance;
  }

  recordNodeExecution(
    nodeName: string,
    status: "success" | "error",
    duration: number,
  ) {
    this.nodeExecutions.inc({ node_name: nodeName, status });
    this.nodeLatency.observe({ node_name: nodeName }, duration / 1000);
  }

  recordStreamChunk(type: string) {
    this.streamChunks.inc({ type });
  }

  recordWorkflowGeneration(duration: number) {
    this.workflowGenerationTime.observe(duration / 1000);
  }

  setActiveStreams(count: number) {
    this.activeStreams.set(count);
  }

  recordCheckpointSize(threadId: string, sizeBytes: number) {
    this.checkpointSize.set({ thread_id: threadId }, sizeBytes);
  }

  async getMetrics(): Promise<string> {
    return register.metrics();
  }
}
```

## Production Deployment Considerations

### 1. Environment Configuration

```typescript
// services/intelligence/backend/config/production.config.ts
export interface ProductionConfig {
  // LLM Configuration
  llm: {
    provider: "azure" | "openai" | "anthropic";
    model: string;
    temperature: number;
    maxTokens: number;
    timeout: number;
    retryAttempts: number;
    rateLimit: {
      requestsPerMinute: number;
      tokensPerMinute: number;
    };
  };

  // Checkpointing
  checkpointing: {
    postgres: {
      connectionString: string;
      maxConnections: number;
      idleTimeout: number;
    };
    redis: {
      url: string;
      maxRetries: number;
      retryDelay: number;
    };
    hybrid: {
      primaryStore: "postgres" | "redis";
      cacheStore: "redis" | "memory";
      cacheTTL: number;
    };
  };

  // Streaming
  streaming: {
    bufferSize: number;
    backpressureThreshold: number;
    maxConcurrentStreams: number;
    streamTimeout: number;
  };

  // Monitoring
  monitoring: {
    telemetry: {
      enabled: boolean;
      endpoint: string;
      samplingRate: number;
    };
    metrics: {
      enabled: boolean;
      port: number;
      path: string;
    };
    logging: {
      level: "debug" | "info" | "warn" | "error";
      format: "json" | "text";
    };
  };

  // Resilience
  resilience: {
    circuitBreaker: {
      threshold: number;
      timeout: number;
      resetTimeout: number;
    };
    retry: {
      maxRetries: number;
      baseDelay: number;
      maxDelay: number;
      factor: number;
    };
    timeout: {
      nodeExecution: number;
      graphExecution: number;
      apiCalls: number;
    };
  };
}

export function getProductionConfig(): ProductionConfig {
  const env = process.env.NODE_ENV || "development";

  return {
    llm: {
      provider: (process.env.LLM_PROVIDER as any) || "azure",
      model: process.env.LLM_MODEL || "gpt-4-turbo",
      temperature: parseFloat(process.env.LLM_TEMPERATURE || "0.3"),
      maxTokens: parseInt(process.env.LLM_MAX_TOKENS || "4000"),
      timeout: parseInt(process.env.LLM_TIMEOUT || "30000"),
      retryAttempts: parseInt(process.env.LLM_RETRY_ATTEMPTS || "3"),
      rateLimit: {
        requestsPerMinute: parseInt(process.env.LLM_RATE_LIMIT_RPM || "60"),
        tokensPerMinute: parseInt(process.env.LLM_RATE_LIMIT_TPM || "90000"),
      },
    },
    checkpointing: {
      postgres: {
        connectionString: process.env.DATABASE_URL!,
        maxConnections: parseInt(process.env.DB_MAX_CONNECTIONS || "20"),
        idleTimeout: parseInt(process.env.DB_IDLE_TIMEOUT || "30000"),
      },
      redis: {
        url: process.env.REDIS_URL || "redis://localhost:6379",
        maxRetries: parseInt(process.env.REDIS_MAX_RETRIES || "3"),
        retryDelay: parseInt(process.env.REDIS_RETRY_DELAY || "1000"),
      },
      hybrid: {
        primaryStore: "postgres",
        cacheStore: "redis",
        cacheTTL: parseInt(process.env.CACHE_TTL || "3600"),
      },
    },
    streaming: {
      bufferSize: parseInt(process.env.STREAM_BUFFER_SIZE || "16384"),
      backpressureThreshold: parseInt(process.env.STREAM_BACKPRESSURE || "100"),
      maxConcurrentStreams: parseInt(process.env.MAX_STREAMS || "100"),
      streamTimeout: parseInt(process.env.STREAM_TIMEOUT || "300000"),
    },
    monitoring: {
      telemetry: {
        enabled: process.env.TELEMETRY_ENABLED === "true",
        endpoint: process.env.TELEMETRY_ENDPOINT || "http://localhost:4317",
        samplingRate: parseFloat(process.env.TELEMETRY_SAMPLING || "0.1"),
      },
      metrics: {
        enabled: process.env.METRICS_ENABLED === "true",
        port: parseInt(process.env.METRICS_PORT || "9090"),
        path: process.env.METRICS_PATH || "/metrics",
      },
      logging: {
        level: (process.env.LOG_LEVEL as any) || "info",
        format: (process.env.LOG_FORMAT as any) || "json",
      },
    },
    resilience: {
      circuitBreaker: {
        threshold: parseInt(process.env.CIRCUIT_THRESHOLD || "5"),
        timeout: parseInt(process.env.CIRCUIT_TIMEOUT || "60000"),
        resetTimeout: parseInt(process.env.CIRCUIT_RESET || "120000"),
      },
      retry: {
        maxRetries: parseInt(process.env.MAX_RETRIES || "3"),
        baseDelay: parseInt(process.env.RETRY_BASE_DELAY || "1000"),
        maxDelay: parseInt(process.env.RETRY_MAX_DELAY || "30000"),
        factor: parseFloat(process.env.RETRY_FACTOR || "2"),
      },
      timeout: {
        nodeExecution: parseInt(process.env.NODE_TIMEOUT || "30000"),
        graphExecution: parseInt(process.env.GRAPH_TIMEOUT || "300000"),
        apiCalls: parseInt(process.env.API_TIMEOUT || "10000"),
      },
    },
  };
}
```

### 2. Resource Requirements

```yaml
# kubernetes/intelligence-service.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: intelligence-service
spec:
  replicas: 3
  selector:
    matchLabels:
      app: intelligence-service
  template:
    metadata:
      labels:
        app: intelligence-service
    spec:
      containers:
        - name: intelligence-service
          image: intelligence-service:latest
          resources:
            requests:
              memory: "2Gi"
              cpu: "1000m"
            limits:
              memory: "4Gi"
              cpu: "2000m"
          env:
            - name: NODE_OPTIONS
              value: "--max-old-space-size=3072"
            - name: UV_THREADPOOL_SIZE
              value: "16"
          livenessProbe:
            httpGet:
              path: /health
              port: 8080
            initialDelaySeconds: 30
            periodSeconds: 10
          readinessProbe:
            httpGet:
              path: /ready
              port: 8080
            initialDelaySeconds: 10
            periodSeconds: 5
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: intelligence-service-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: intelligence-service
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
    - type: Pods
      pods:
        metric:
          name: intelligence_active_streams
        target:
          type: AverageValue
          averageValue: "50"
```

### 3. Rollback Procedures

```typescript
// services/intelligence/backend/scripts/rollback.ts
import { prisma } from "@/db/connection";
import log from "encore.dev/log";

export async function rollbackDeployment(version: string) {
  const steps = [
    // Step 1: Stop new requests
    async () => {
      log.info("Setting service to maintenance mode");
      await setMaintenanceMode(true);
    },

    // Step 2: Drain active streams
    async () => {
      log.info("Draining active streams");
      await drainActiveStreams();
    },

    // Step 3: Checkpoint all active sessions
    async () => {
      log.info("Checkpointing active sessions");
      await checkpointActiveSessions();
    },

    // Step 4: Switch to previous version
    async () => {
      log.info("Switching to previous version", { version });
      await switchVersion(version);
    },

    // Step 5: Validate rollback
    async () => {
      log.info("Validating rollback");
      await validateRollback();
    },

    // Step 6: Resume service
    async () => {
      log.info("Resuming service");
      await setMaintenanceMode(false);
    },
  ];

  for (const [index, step] of steps.entries()) {
    try {
      await step();
      log.info(`Rollback step ${index + 1} completed`);
    } catch (error) {
      log.error(`Rollback step ${index + 1} failed`, {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(`Rollback failed at step ${index + 1}`);
    }
  }
}

async function setMaintenanceMode(enabled: boolean) {
  // Implementation
}

async function drainActiveStreams() {
  // Wait for active streams to complete or timeout
  const timeout = 30000; // 30 seconds
  const start = Date.now();

  while (Date.now() - start < timeout) {
    const activeStreams = await getActiveStreamCount();
    if (activeStreams === 0) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

async function checkpointActiveSessions() {
  // Save all active session states
  const sessions = await getActiveSessions();

  for (const session of sessions) {
    await saveCheckpoint(session.id, session.state);
  }
}

async function switchVersion(version: string) {
  // Update deployment to use previous version
  // This would typically involve Kubernetes API or deployment tool
}

async function validateRollback() {
  // Run health checks on rolled back version
  const healthCheck = await fetch("http://localhost:8080/health");

  if (!healthCheck.ok) {
    throw new Error("Health check failed after rollback");
  }
}
```

## Documentation References

- **LangGraph Documentation**: https://langchain-ai.github.io/langgraph/
- **LangGraph API Reference**: https://langchain-ai.github.io/langgraph/reference/
- **LangChain Expression Language**: https://python.langchain.com/docs/expression_language/
- **LangChain Tools**: https://python.langchain.com/docs/modules/agents/tools/
- **OpenTelemetry Node.js**: https://opentelemetry.io/docs/instrumentation/js/

## Common Pitfalls to Avoid

1. **State Mutation**: Always return new state objects from nodes, never mutate existing state
2. **Memory Leaks**: Properly clean up event listeners and Redis connections
3. **Checkpointing Overhead**: Don't checkpoint after every node, use selective checkpointing
4. **Stream Buffering**: Monitor buffer sizes to prevent memory issues
5. **Error Propagation**: Ensure errors are properly caught and transformed at graph boundaries
6. **Tool Timeout**: Set appropriate timeouts for tool calls to prevent hanging
7. **Circular Dependencies**: Avoid circular edges in the graph that could cause infinite loops
8. **Resource Exhaustion**: Implement proper connection pooling for database and Redis

This implementation guide provides a comprehensive roadmap for refactoring your intelligence service to use modern LangGraph patterns. The key is to approach the refactoring incrementally, testing each phase thoroughly before moving to the next.
