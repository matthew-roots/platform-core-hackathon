# PROMPT 01_02: Create Type Definitions & Interfaces

**Agent**: agentic-llm-architect  
**Phase**: 1 - Foundation & Setup (Parallel)  
**Priority**: High

## Objective

Create comprehensive type definitions for AI SDK integration that will serve as the foundation for the intelligence service's data structures.

## Context

This is a greenfield implementation using Vercel AI SDK's native types. We'll use Vercel's built-in `Message` type and streaming protocol instead of creating custom DTOs. We only need to define types for provider configuration, agent metadata, and organization context.

## Instructions

### 1. Create Backend Type Definitions

Create `services/types/ai-sdk.types.ts`:

```typescript
import type { Message } from "ai";

// Organization context that wraps Vercel AI SDK requests
export interface OrganizationContext {
  organizationId: string;
  userId: string;
  sessionId?: string;
  organizationId?: string;
  projectId?: string;
}

// Provider configuration
export interface AIProviderConfig {
  provider: "openai" | "anthropic" | "azure";
  apiKey: string;
  baseURL?: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  streamingEnabled?: boolean;
}

// Agent metadata for LangGraph agents
export interface AgentMetadata {
  id: string;
  name: string;
  type: "intent" | "workflow" | "refinement" | "validation" | "supervisor";
  systemPrompt: string;
  model?: string;
  temperature?: number;
  confidence?: number;
}

// Workflow generation context for streaming
export interface WorkflowGenerationContext {
  phase:
    | "metadata"
    | "skeleton"
    | "states"
    | "functions"
    | "validation"
    | "complete";
  progress: number;
  partialSpec: any;
  errors?: string[];
  workflowId?: string;
  version?: number;
}

// Enhanced message with organization context
export interface EnhancedMessage extends Message {
  metadata?: {
    organizationId?: string;
    sessionId?: string;
    agentType?: AgentMetadata["type"];
    workflowContext?: WorkflowGenerationContext;
    confidence?: number;
  };
}

// Request wrapper for Vercel AI SDK endpoints
export interface AIRequestContext {
  messages: Message[]; // Standard Vercel AI SDK messages
  context?: OrganizationContext;
  config?: {
    provider?: string;
    model?: string;
    temperature?: number;
  };
}
```

### 2. Create Frontend Type Definitions

Create `frontend/app/types/ai-sdk.types.ts`:

```typescript
import type { Message, CreateMessage } from "ai";
import type { UseChatHelpers } from "ai/react";

// Enhanced message type for UI display
export interface UIMessage extends Message {
  status?: "pending" | "streaming" | "complete" | "error";
  metadata?: {
    duration?: number;
    model?: string;
    tokenCount?: number;
    workflowChunk?: WorkflowChunk;
    agentType?: string;
    confidence?: number;
  };
}

// Workflow chunk for progressive rendering
export interface WorkflowChunk {
  id: string;
  type: "workflow_chunk";
  phase: string;
  component: string;
  data: any;
  progress: number;
  timestamp: number;
}

// Canvas integration for workflow visualization
export interface CanvasAction {
  type: "create_node" | "update_node" | "delete_node" | "create_edge";
  payload: any;
  source: "ai" | "user";
  timestamp: number;
}

// XState context for state management
export interface AIStateMachineContext {
  messages: Message[]; // Use native Message type
  workflowSpec?: any;
  error?: Error;
  connectionStatus: "connected" | "connecting" | "disconnected";
  retryCount: number;
}

// Custom hook options extending Vercel's
export interface UseAIChatOptions {
  sessionId?: string;
  organizationId?: string;
  onWorkflowChunk?: (chunk: WorkflowChunk) => void;
  enableStreaming?: boolean;
  autoRetry?: boolean;
}
```

### 3. Create Shared Configuration Types

Create `libraries/ai-sdk-shared/types.ts`:

```typescript
// Provider enum
export enum AIProvider {
  OpenAI = "openai",
  Anthropic = "anthropic",
  Azure = "azure",
}

// Global AI configuration
export interface AIConfig {
  defaultProvider: AIProvider;
  providers: Record<AIProvider, ProviderConfig>;
  streaming: {
    enabled: boolean;
    timeout: number;
  };
  retry: {
    maxAttempts: number;
    backoffMs: number;
  };
}

export interface ProviderConfig {
  apiKey: string;
  baseURL?: string;
  models: string[];
  defaultModel: string;
  rateLimit?: {
    requestsPerMinute: number;
    tokensPerMinute: number;
  };
}

// Error types for better error handling
export interface AIError extends Error {
  code: "PROVIDER_ERROR" | "RATE_LIMIT" | "INVALID_RESPONSE" | "TIMEOUT";
  provider?: AIProvider;
  retryable: boolean;
  details?: any;
}
```

## Success Criteria

- [ ] All type files compile without errors
- [ ] Full TypeScript intellisense support
- [ ] Types exported and importable
- [ ] Compatible with both backend and frontend

## Validation

```typescript
// Test type imports
import { Message } from "ai";
import { OrganizationContext, AgentMetadata } from "@/types/ai-sdk.types";
import { UIMessage, WorkflowChunk } from "@/app/types/ai-sdk.types";

// Verify native Vercel types work
const message: Message = {
  id: "1",
  role: "user",
  content: "test",
};

// Test our context wrapper
const context: OrganizationContext = {
  organizationId: "org-1",
  userId: "user-1",
  sessionId: "session-1",
};

// Test UI message extension
const uiMessage: UIMessage = {
  ...message,
  status: "complete",
  metadata: {
    agentType: "workflow",
  },
};
```

## Notes

- Use strict TypeScript settings
- Document all type exports
- Consider using type guards for runtime validation
- Keep types close to their usage when possible
- Ensure types align with Vercel AI SDK v5.0
