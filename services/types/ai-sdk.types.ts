/**
 * Vercel AI SDK Backend Type Definitions
 * 
 * This file contains comprehensive type definitions for the Vercel AI SDK
 * backend implementation, including streaming, message handling, and tool execution.
 */

import type {
  UIMessage as Message,
  ModelMessage,
  CoreAssistantMessage,
  CoreUserMessage,
  CoreSystemMessage,
  CoreToolMessage,
  ToolCallPart,
  ToolResultPart,
  LanguageModel,
  EmbeddingModel,
  GenerateTextResult,
  GenerateObjectResult,
  StreamTextResult,
  StreamObjectResult,
  Tool as CoreTool,
  ToolChoice,
  FinishReason,
  LanguageModelUsage,
  ProviderMetadata,
} from 'ai';

import type {
  JSONSchema7,
  JSONSchema7Definition,
} from 'json-schema';

// Re-export core types for convenience
export type {
  Message,
  ModelMessage,
  CoreAssistantMessage,
  CoreUserMessage,
  CoreSystemMessage,
  CoreToolMessage,
  ToolCallPart,
  ToolResultPart,
  LanguageModel,
  EmbeddingModel,
  GenerateTextResult,
  GenerateObjectResult,
  StreamTextResult,
  StreamObjectResult,
  CoreTool,
  ToolChoice,
  FinishReason,
  LanguageModelUsage,
  ProviderMetadata,
};

// ============================================================================
// Core Types
// ============================================================================

/**
 * Base message type with additional metadata
 */
export interface AIMessage extends Message {
  /** Unique identifier for the message */
  id: string;
  /** Timestamp when the message was created */
  createdAt: Date;
  /** Optional metadata for the message */
  metadata?: Record<string, unknown>;
  /** Organization ID for multi-organization support */
  organizationId?: string;
  /** Project ID for project-level isolation */
  projectId?: string;
}

/**
 * Extended tool definition with validation and metadata
 */
export interface AITool<TParameters = unknown, TResult = unknown> {
  /** Tool name */
  name: string;
  /** Tool description for LLM context */
  description: string;
  /** JSON Schema for parameter validation */
  parameters: JSONSchema7;
  /** Tool execution function */
  execute?: (args: TParameters) => Promise<TResult> | TResult;
  /** Optional examples of tool usage */
  examples?: Array<{
    input: TParameters;
    output: TResult;
    description?: string;
  }>;
  /** Rate limiting configuration */
  rateLimit?: {
    maxCalls: number;
    windowMs: number;
  };
  /** Required permissions to execute this tool */
  requiredPermissions?: string[];
  /** Tool versioning information */
  version?: string;
  /** Whether this tool can be executed in parallel */
  parallel?: boolean;
}

/**
 * Tool execution context with request information
 */
export interface ToolExecutionContext {
  /** Current user ID */
  userId: string;
  /** Organization ID */
  organizationId: string;
  /** Project ID if applicable */
  projectId?: string;
  /** Session ID for tracking */
  sessionId: string;
  /** Request trace ID for debugging */
  traceId: string;
  /** User permissions */
  permissions: string[];
  /** Additional context data */
  metadata?: Record<string, unknown>;
}

/**
 * Enhanced tool result with execution metadata
 */
export interface EnhancedToolResult<T = unknown> extends ToolResultPart {
  /** Execution duration in milliseconds */
  duration: number;
  /** Whether the execution was successful */
  success: boolean;
  /** Error details if execution failed */
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  /** Execution timestamp */
  executedAt: Date;
  /** Resource usage metrics */
  metrics?: {
    tokensUsed?: number;
    apiCalls?: number;
    [key: string]: unknown;
  };
}

// ============================================================================
// Streaming Types
// ============================================================================

/**
 * Stream chunk types for real-time processing
 */
export type StreamChunkType =
  | 'text'
  | 'tool-call'
  | 'tool-result'
  | 'finish'
  | 'error'
  | 'metadata';

/**
 * Base stream chunk interface
 */
export interface BaseStreamChunk {
  /** Chunk type identifier */
  type: StreamChunkType;
  /** Chunk sequence number */
  index: number;
  /** Timestamp when chunk was generated */
  timestamp: Date;
}

/**
 * Text stream chunk
 */
export interface TextStreamChunk extends BaseStreamChunk {
  type: 'text';
  /** Text content */
  content: string;
  /** Whether this completes a token */
  isComplete: boolean;
}

/**
 * Tool call stream chunk
 */
export interface ToolCallStreamChunk extends BaseStreamChunk {
  type: 'tool-call';
  /** Tool invocation details */
  toolCall: ToolCallPart;
  /** Tool execution status */
  status: 'pending' | 'executing' | 'completed' | 'failed';
}

/**
 * Tool result stream chunk
 */
export interface ToolResultStreamChunk extends BaseStreamChunk {
  type: 'tool-result';
  /** Tool execution result */
  result: EnhancedToolResult;
  /** Tool call ID this result corresponds to */
  toolCallId: string;
}

/**
 * Stream finish chunk with completion metadata
 */
export interface FinishStreamChunk extends BaseStreamChunk {
  type: 'finish';
  /** Reason for stream completion */
  finishReason: FinishReason;
  /** Token usage statistics */
  usage: LanguageModelUsage;
  /** Total execution time */
  totalDuration: number;
}

/**
 * Error stream chunk
 */
export interface ErrorStreamChunk extends BaseStreamChunk {
  type: 'error';
  /** Error details */
  error: {
    code: string;
    message: string;
    recoverable: boolean;
    details?: unknown;
  };
}

/**
 * Metadata stream chunk for additional information
 */
export interface MetadataStreamChunk extends BaseStreamChunk {
  type: 'metadata';
  /** Metadata key-value pairs */
  metadata: Record<string, unknown>;
}

/**
 * Union type for all stream chunks
 */
export type StreamChunk =
  | TextStreamChunk
  | ToolCallStreamChunk
  | ToolResultStreamChunk
  | FinishStreamChunk
  | ErrorStreamChunk
  | MetadataStreamChunk;

/**
 * Stream controller for managing streaming responses
 */
export interface StreamController {
  /** Send a chunk to the stream */
  send(chunk: StreamChunk): void;
  /** Close the stream */
  close(): void;
  /** Abort the stream with an error */
  abort(error: Error): void;
  /** Check if stream is active */
  isActive(): boolean;
  /** Get stream statistics */
  getStats(): StreamStats;
}

/**
 * Stream statistics
 */
export interface StreamStats {
  /** Number of chunks sent */
  chunkCount: number;
  /** Total bytes sent */
  bytesSent: number;
  /** Stream duration in milliseconds */
  duration: number;
  /** Average chunk size */
  avgChunkSize: number;
  /** Stream start time */
  startTime: Date;
  /** Stream end time if completed */
  endTime?: Date;
}

// ============================================================================
// Provider Configuration
// ============================================================================

/**
 * AI provider types
 */
export type AIProvider =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'azure-openai'
  | 'cohere'
  | 'huggingface'
  | 'replicate'
  | 'together'
  | 'perplexity'
  | 'groq'
  | 'mistral'
  | 'custom';

/**
 * Model capability flags
 */
export interface ModelCapabilities {
  /** Supports text generation */
  chat: boolean;
  /** Supports function/tool calling */
  tools: boolean;
  /** Supports vision/image input */
  vision: boolean;
  /** Supports JSON mode */
  json: boolean;
  /** Supports streaming responses */
  streaming: boolean;
  /** Supports embeddings generation */
  embeddings: boolean;
  /** Maximum context window size */
  maxTokens: number;
  /** Maximum output tokens */
  maxOutputTokens: number;
  /** Supported input modalities */
  inputModalities: Array<'text' | 'image' | 'audio' | 'video'>;
  /** Supported output modalities */
  outputModalities: Array<'text' | 'image' | 'audio'>;
}

/**
 * Provider-specific configuration
 */
export interface ProviderConfig {
  /** Provider type */
  provider: AIProvider;
  /** API key or credentials */
  apiKey: string;
  /** Base URL for API calls */
  baseUrl?: string;
  /** Organization ID for provider */
  organizationId?: string;
  /** Default model to use */
  defaultModel?: string;
  /** Request timeout in milliseconds */
  timeout?: number;
  /** Retry configuration */
  retry?: {
    maxAttempts: number;
    initialDelayMs: number;
    maxDelayMs: number;
  };
  /** Custom headers for requests */
  headers?: Record<string, string>;
  /** Proxy configuration */
  proxy?: {
    host: string;
    port: number;
    auth?: {
      username: string;
      password: string;
    };
  };
}

/**
 * Model configuration with capabilities
 */
export interface ModelConfig {
  /** Model identifier */
  id: string;
  /** Provider for this model */
  provider: AIProvider;
  /** Model capabilities */
  capabilities: ModelCapabilities;
  /** Model-specific parameters */
  parameters?: {
    temperature?: number;
    topP?: number;
    topK?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
    stopSequences?: string[];
    seed?: number;
  };
  /** Cost per token (if applicable) */
  pricing?: {
    inputCostPer1kTokens: number;
    outputCostPer1kTokens: number;
    currency: string;
  };
}

// ============================================================================
// Session Management
// ============================================================================

/**
 * Chat session configuration
 */
export interface ChatSession {
  /** Unique session identifier */
  id: string;
  /** User ID associated with the session */
  userId: string;
  /** Organization ID */
  organizationId: string;
  /** Project ID if applicable */
  projectId?: string;
  /** Session creation timestamp */
  createdAt: Date;
  /** Last activity timestamp */
  lastActivityAt: Date;
  /** Session metadata */
  metadata?: Record<string, unknown>;
  /** Session state */
  state: 'active' | 'paused' | 'completed' | 'expired';
  /** Message history */
  messages: AIMessage[];
  /** Session configuration */
  config: SessionConfig;
}

/**
 * Session configuration options
 */
export interface SessionConfig {
  /** Model configuration */
  model: ModelConfig;
  /** System prompt */
  systemPrompt?: string;
  /** Available tools */
  tools?: AITool[];
  /** Maximum messages to retain */
  maxMessages?: number;
  /** Session timeout in milliseconds */
  timeoutMs?: number;
  /** Whether to persist session */
  persistent?: boolean;
  /** Custom parameters */
  parameters?: Record<string, unknown>;
}

/**
 * Session update payload
 */
export interface SessionUpdate {
  /** Update session metadata */
  metadata?: Record<string, unknown>;
  /** Update session state */
  state?: ChatSession['state'];
  /** Add or update tools */
  tools?: AITool[];
  /** Update model configuration */
  modelConfig?: Partial<ModelConfig>;
}

// ============================================================================
// Request/Response Types
// ============================================================================

/**
 * Chat completion request
 */
export interface ChatCompletionRequest {
  /** Session ID or create new session */
  sessionId?: string;
  /** Messages for the completion */
  messages: ModelMessage[];
  /** Model to use (overrides session config) */
  model?: string;
  /** Tools available for this request */
  tools?: AITool[];
  /** Tool choice strategy */
  toolChoice?: ToolChoice<any>;
  /** Streaming configuration */
  stream?: boolean;
  /** Generation parameters */
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
    topK?: number;
    stopSequences?: string[];
    seed?: number;
  };
  /** Request metadata */
  metadata?: Record<string, unknown>;
  /** Request timeout override */
  timeoutMs?: number;
}

/**
 * Chat completion response
 */
export interface ChatCompletionResponse {
  /** Response ID */
  id: string;
  /** Session ID */
  sessionId: string;
  /** Generated message */
  message: CoreAssistantMessage;
  /** Finish reason */
  finishReason: FinishReason;
  /** Token usage */
  usage: LanguageModelUsage;
  /** Model used */
  model: string;
  /** Response metadata */
  metadata?: Record<string, unknown>;
  /** Tool results if any */
  toolResults?: EnhancedToolResult[];
  /** Response timestamp */
  timestamp: Date;
  /** Processing duration */
  duration: number;
}

/**
 * Streaming response handler
 */
export interface StreamingResponseHandler {
  /** Handle text chunks */
  onText?: (text: string) => void;
  /** Handle tool calls */
  onToolCall?: (toolCall: ToolCallPart) => void;
  /** Handle tool results */
  onToolResult?: (result: EnhancedToolResult) => void;
  /** Handle completion */
  onFinish?: (response: ChatCompletionResponse) => void;
  /** Handle errors */
  onError?: (error: Error) => void;
  /** Handle metadata updates */
  onMetadata?: (metadata: Record<string, unknown>) => void;
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * AI SDK error codes
 */
export type AIErrorCode =
  | 'PROVIDER_ERROR'
  | 'MODEL_NOT_FOUND'
  | 'RATE_LIMIT_EXCEEDED'
  | 'INVALID_REQUEST'
  | 'AUTHENTICATION_FAILED'
  | 'TOOL_EXECUTION_FAILED'
  | 'STREAM_ERROR'
  | 'TIMEOUT'
  | 'CONTEXT_LENGTH_EXCEEDED'
  | 'INVALID_TOOL_CALL'
  | 'SESSION_EXPIRED'
  | 'PERMISSION_DENIED';

/**
 * AI SDK error class
 */
export class AIError extends Error {
  constructor(
    public code: AIErrorCode,
    message: string,
    public details?: unknown,
    public recoverable: boolean = false
  ) {
    super(message);
    this.name = 'AIError';
  }
}

// ============================================================================
// Utility Types
// ============================================================================

/**
 * Token counter function type
 */
export type TokenCounter = (text: string, model?: string) => number;

/**
 * Message formatter function type
 */
export type MessageFormatter = (
  messages: ModelMessage[],
  options?: { includeSystem?: boolean; maxTokens?: number }
) => string;

/**
 * Tool validator function type
 */
export type ToolValidator = (
  tool: AITool,
  params: unknown
) => { valid: boolean; errors?: string[] };

/**
 * Response transformer function type
 */
export type ResponseTransformer<T = unknown> = (
  response: ChatCompletionResponse
) => T;

/**
 * Middleware function for request/response processing
 */
export interface AIMiddleware {
  /** Unique identifier for the middleware */
  id: string;
  /** Process request before sending to provider */
  beforeRequest?: (request: ChatCompletionRequest) => Promise<ChatCompletionRequest>;
  /** Process response after receiving from provider */
  afterResponse?: (response: ChatCompletionResponse) => Promise<ChatCompletionResponse>;
  /** Handle errors */
  onError?: (error: AIError) => Promise<void>;
  /** Process stream chunks */
  onStreamChunk?: (chunk: StreamChunk) => Promise<StreamChunk | null>;
}

/**
 * Cache configuration for responses
 */
export interface CacheConfig {
  /** Enable caching */
  enabled: boolean;
  /** Cache TTL in seconds */
  ttl: number;
  /** Maximum cache size in MB */
  maxSize: number;
  /** Cache key generator */
  keyGenerator: (request: ChatCompletionRequest) => string;
  /** Cache storage adapter */
  storage: 'memory' | 'redis' | 'custom';
}

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  /** Maximum requests per window */
  maxRequests: number;
  /** Time window in milliseconds */
  windowMs: number;
  /** Rate limit by */
  by: 'user' | 'organization' | 'ip' | 'session';
  /** Custom key generator */
  keyGenerator?: (context: ToolExecutionContext) => string;
  /** Skip rate limiting for certain conditions */
  skip?: (context: ToolExecutionContext) => boolean;
}

/**
 * Monitoring and observability configuration
 */
export interface MonitoringConfig {
  /** Enable monitoring */
  enabled: boolean;
  /** Metrics to collect */
  metrics: {
    requests?: boolean;
    latency?: boolean;
    tokens?: boolean;
    errors?: boolean;
    tools?: boolean;
  };
  /** Tracing configuration */
  tracing?: {
    enabled: boolean;
    serviceName: string;
    exporters: Array<'console' | 'jaeger' | 'zipkin' | 'otlp'>;
  };
  /** Custom event handler */
  onEvent?: (event: MonitoringEvent) => void;
}

/**
 * Monitoring event
 */
export interface MonitoringEvent {
  /** Event type */
  type: 'request' | 'response' | 'error' | 'tool_execution' | 'stream_chunk';
  /** Event timestamp */
  timestamp: Date;
  /** Event data */
  data: Record<string, unknown>;
  /** Associated trace ID */
  traceId?: string;
  /** Event duration if applicable */
  duration?: number;
}

/**
 * Type guard for checking if a value is a ModelMessage
 */
export function isModelMessage(value: unknown): value is ModelMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'role' in value &&
    typeof (value as any).role === 'string'
  );
}

/**
 * Type guard for checking if a value is a ToolCallPart
 */
export function isToolCallPart(value: unknown): value is ToolCallPart {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    (value as any).type === 'tool-call'
  );
}

/**
 * Type guard for checking if an error is an AIError
 */
export function isAIError(error: unknown): error is AIError {
  return error instanceof AIError;
}

// ============================================================================
// Additional Types from Prompt 01_02
// ============================================================================

/**
 * Organization context that wraps Vercel AI SDK requests
 */
export interface OrganizationContext {
  organizationId: string;
  userId: string;
  sessionId?: string;
  organizationId?: string;
  projectId?: string;
}

/**
 * Provider configuration for AI SDK
 */
export interface AIProviderConfig {
  provider: 'openai' | 'anthropic' | 'azure';
  apiKey: string;
  baseURL?: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  streamingEnabled?: boolean;
}

/**
 * Agent metadata for LangGraph agents
 */
export interface AgentMetadata {
  id: string;
  name: string;
  type: 'intent' | 'workflow' | 'refinement' | 'validation' | 'supervisor';
  systemPrompt: string;
  model?: string;
  temperature?: number;
  confidence?: number;
}

/**
 * Workflow generation context for streaming
 */
export interface WorkflowGenerationContext {
  phase: 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
  progress: number;
  partialSpec: any;
  errors?: string[];
  workflowId?: string;
  version?: number;
}

/**
 * Enhanced message with organization context
 */
export interface EnhancedMessage extends Message {
  metadata?: {
    organizationId?: string;
    sessionId?: string;
    agentType?: AgentMetadata['type'];
    workflowContext?: WorkflowGenerationContext;
    confidence?: number;
  };
}

/**
 * Request wrapper for Vercel AI SDK endpoints
 */
export interface AIRequestContext {
  messages: Message[];  // Standard Vercel AI SDK messages
  context?: OrganizationContext;
  config?: {
    provider?: string;
    model?: string;
    temperature?: number;
  };
}
