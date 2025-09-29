# PROMPT 01_02: Create Type Definitions & Interfaces

**Agent**: agentic-llm-architect  
**Phase**: 1 - Foundation & Setup (Parallel)  
**Priority**: High  

## Objective
Create comprehensive type definitions for AI SDK integration that will serve as the foundation for the intelligence service's data structures.

## Context
This is a greenfield implementation. We're creating new type definitions for the AI SDK integration that will form the foundation of our intelligence service's data structures.

## Instructions

### 1. Create Backend Type Definitions
Create `services/types/ai-sdk.types.ts`:

```typescript
import type { CoreMessage, ToolCall, ToolResult } from 'ai';

// Define our own DTO types for the intelligence service
export interface ProcessRequestDto {
  message: string;
  organizationId: string;
  sessionId?: string;
  context?: any;
  model?: string;
}

export interface ProcessStreamChunkDto {
  id: string;
  type: string;
  content?: string;
  delta?: string;
  finished?: boolean;
  error?: string;
  timestamp: number;
  metadata?: any;
}

// Core AI SDK message types
export interface AIMessage extends CoreMessage {
  id: string;
  organizationId: string;
  sessionId?: string;
  metadata?: {
    workflowId?: string;
    agentType?: 'intent' | 'workflow' | 'refinement' | 'validation';
    confidence?: number;
  };
}

// Stream event types for compatibility
export interface AIStreamEvent {
  type: 'text' | 'tool_call' | 'tool_result' | 'workflow_chunk' | 'error' | 'finish';
  id: string;
  data: any;
  timestamp: number;
}

// Tool/Function definitions
export interface AIToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, any>; // Zod schema
  execute: (params: any) => Promise<any>;
  metadata?: {
    agent?: string;
    category?: string;
    requiresAuth?: boolean;
  };
}

// Provider configuration
export interface AIProviderConfig {
  provider: 'openai' | 'anthropic' | 'azure';
  apiKey: string;
  baseURL?: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  streamingEnabled?: boolean;
}

// Conversion interfaces
export interface MessageConverter {
  toAIMessage(dto: ProcessRequestDto): AIMessage[];
  fromAIMessage(message: CoreMessage): ProcessRequestDto;
  toStreamChunk(event: AIStreamEvent): ProcessStreamChunkDto;
  fromStreamChunk(chunk: ProcessStreamChunkDto): AIStreamEvent;
}

// Session state for AI interactions
export interface AISessionState {
  sessionId: string;
  organizationId: string;
  messages: AIMessage[];
  context: {
    workflowDrafts?: any[];
    currentIntent?: string;
    agentStack?: string[];
  };
  metadata: Record<string, any>;
}

// Agent-specific types
export interface AIAgent {
  id: string;
  name: string;
  systemPrompt: string;
  tools: AIToolDefinition[];
  model?: string;
  temperature?: number;
}

// Workflow generation types
export interface WorkflowGenerationContext {
  phase: 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
  progress: number;
  partialSpec: any;
  errors?: string[];
}
```

### 2. Create Frontend Type Definitions
Create `frontend/app/types/ai-sdk.types.ts`:

```typescript
import type { Message, CreateMessage, UseAssistantHelpers } from '@ai-sdk/react';

// UI State types for chat components
export interface AIChatUIState {
  messages: UIMessage[];
  isStreaming: boolean;
  isLoading: boolean;
  error?: Error;
  canSend: boolean;
}

export interface UIMessage extends Message {
  id: string;
  status?: 'pending' | 'streaming' | 'complete' | 'error';
  toolInvocations?: ToolInvocation[];
  workflowChunks?: WorkflowChunk[];
  metadata?: {
    duration?: number;
    model?: string;
    tokenCount?: number;
  };
}

// Hook return types
export interface UseAIChatReturn {
  messages: UIMessage[];
  input: string;
  setInput: (input: string) => void;
  append: (message: CreateMessage) => Promise<void>;
  reload: () => Promise<void>;
  stop: () => void;
  isLoading: boolean;
  error?: Error;
  // Custom additions
  clearMessages: () => void;
  exportChat: () => string;
  importChat: (data: string) => void;
}

// Stream handling types
export interface StreamHandler {
  onStart?: () => void;
  onToken?: (token: string) => void;
  onToolCall?: (tool: ToolInvocation) => void;
  onWorkflowChunk?: (chunk: WorkflowChunk) => void;
  onComplete?: (message: UIMessage) => void;
  onError?: (error: Error) => void;
}

// Tool invocation types
export interface ToolInvocation {
  id: string;
  toolName: string;
  args: Record<string, any>;
  result?: any;
  status: 'pending' | 'running' | 'complete' | 'error';
  startTime: number;
  endTime?: number;
}

// Workflow chunk types
export interface WorkflowChunk {
  id: string;
  type: 'workflow_chunk';
  phase: string;
  component: string;
  data: any;
  progress: number;
  timestamp: number;
}

// Canvas integration types
export interface CanvasAction {
  type: 'create_node' | 'update_node' | 'delete_node' | 'create_edge';
  payload: any;
  source: 'ai' | 'user';
  timestamp: number;
}

// XState integration types
export interface AIStateMachineContext {
  messages: UIMessage[];
  currentTool?: ToolInvocation;
  workflowSpec?: any;
  error?: Error;
  retryCount: number;
}
```

### 3. Create Shared Types
Create `libraries/ai-sdk-shared/types.ts`:

```typescript
// Shared enums
export enum AIProvider {
  OpenAI = 'openai',
  Anthropic = 'anthropic',
  Azure = 'azure'
}

export enum StreamEventType {
  Text = 'text',
  ToolCall = 'tool_call',
  ToolResult = 'tool_result',
  WorkflowChunk = 'workflow_chunk',
  Error = 'error',
  Finish = 'finish'
}

// Shared interfaces
export interface AIConfig {
  defaultProvider: AIProvider;
  providers: Record<AIProvider, ProviderConfig>;
  streaming: {
    enabled: boolean;
    chunkSize: number;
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

// Error types
export interface AIError extends Error {
  code: 'PROVIDER_ERROR' | 'RATE_LIMIT' | 'INVALID_RESPONSE' | 'TIMEOUT';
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
import { AIMessage, AIStreamEvent } from '@/types/ai-sdk.types';
import { UIMessage, UseAIChatReturn } from '@/app/types/ai-sdk.types';

// Verify type creation
const testMessage: AIMessage = {
  id: '1',
  role: 'user',
  content: 'test',
  organizationId: 'org-1'
};

// Test stream event
const event: AIStreamEvent = {
  type: 'text',
  id: '1',
  data: 'Hello',
  timestamp: Date.now()
};
```

## Notes
- Use strict TypeScript settings
- Document all type exports
- Consider using type guards for runtime validation
- Keep types close to their usage when possible
- Ensure types align with Vercel AI SDK v5.0