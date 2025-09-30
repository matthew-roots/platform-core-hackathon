/**
 * Vercel AI SDK Shared Type Definitions
 * 
 * This file contains shared type definitions and configuration types
 * used across both backend and frontend implementations of the Vercel AI SDK.
 */

// Import from ai package - Message type is used in PlatformMessage interface below

// ============================================================================
// Configuration Types
// ============================================================================

/**
 * Application-wide AI configuration
 */
export interface AIAppConfig {
  /** Application identifier */
  appId: string;
  /** Application version */
  version: string;
  /** Environment */
  environment: 'development' | 'staging' | 'production';
  /** Provider configurations */
  providers: ProviderRegistry;
  /** Model registry */
  models: ModelRegistry;
  /** Feature flags */
  features: FeatureFlags;
  /** Security configuration */
  security: SecurityConfig;
  /** Monitoring configuration */
  monitoring: MonitoringConfig;
  /** Rate limiting configuration */
  rateLimiting: RateLimitingConfig;
  /** Caching configuration */
  caching: CachingConfig;
}

/**
 * Provider registry for managing multiple AI providers
 */
export interface ProviderRegistry {
  /** Default provider */
  default: string;
  /** Available providers */
  providers: Record<string, ProviderDefinition>;
  /** Provider selection strategy */
  selectionStrategy?: 'round-robin' | 'least-latency' | 'cost-optimized' | 'custom';
  /** Custom selector function */
  customSelector?: (context: SelectionContext) => string;
}

/**
 * Provider definition
 */
export interface ProviderDefinition {
  /** Provider type */
  type: 'openai' | 'anthropic' | 'google' | 'azure' | 'custom';
  /** Provider configuration */
  config: {
    apiKey?: string;
    baseUrl?: string;
    organization?: string;
    project?: string;
    region?: string;
    version?: string;
  };
  /** Provider limits */
  limits?: {
    requestsPerMinute?: number;
    tokensPerMinute?: number;
    concurrentRequests?: number;
  };
  /** Provider status */
  status?: 'active' | 'degraded' | 'maintenance' | 'inactive';
  /** Provider metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Model registry
 */
export interface ModelRegistry {
  /** Default model */
  default: string;
  /** Available models */
  models: Record<string, ModelDefinition>;
  /** Model aliases for backwards compatibility */
  aliases?: Record<string, string>;
}

/**
 * Model definition
 */
export interface ModelDefinition {
  /** Model provider */
  provider: string;
  /** Model identifier */
  modelId: string;
  /** Model display name */
  displayName: string;
  /** Model description */
  description?: string;
  /** Model capabilities */
  capabilities: ModelCapabilities;
  /** Model costs */
  costs?: ModelCosts;
  /** Model performance characteristics */
  performance?: ModelPerformance;
  /** Supported languages */
  languages?: string[];
  /** Model tags */
  tags?: string[];
  /** Deprecation status */
  deprecated?: {
    since: string;
    replacement?: string;
    removalDate?: string;
  };
}

/**
 * Model capabilities
 */
export interface ModelCapabilities {
  /** Maximum context length */
  contextWindow: number;
  /** Maximum output tokens */
  maxOutputTokens: number;
  /** Supports function calling */
  functionCalling: boolean;
  /** Supports streaming */
  streaming: boolean;
  /** Supports vision inputs */
  vision: boolean;
  /** Supports audio inputs */
  audio: boolean;
  /** Supports JSON mode */
  jsonMode: boolean;
  /** Supports system messages */
  systemMessages: boolean;
  /** Input modalities */
  inputModalities: Array<'text' | 'image' | 'audio' | 'video'>;
  /** Output modalities */
  outputModalities: Array<'text' | 'image' | 'audio'>;
  /** Fine-tuning available */
  fineTuning?: boolean;
  /** Embeddings generation */
  embeddings?: boolean;
}

/**
 * Model costs
 */
export interface ModelCosts {
  /** Input token cost per 1K tokens */
  inputPer1kTokens: number;
  /** Output token cost per 1K tokens */
  outputPer1kTokens: number;
  /** Currency */
  currency: 'USD' | 'EUR' | 'GBP';
  /** Billing frequency */
  billingFrequency?: 'per-request' | 'monthly' | 'yearly';
  /** Volume discounts */
  volumeDiscounts?: Array<{
    threshold: number;
    discount: number;
  }>;
}

/**
 * Model performance characteristics
 */
export interface ModelPerformance {
  /** Average latency in ms */
  avgLatency: number;
  /** P95 latency in ms */
  p95Latency: number;
  /** P99 latency in ms */
  p99Latency: number;
  /** Tokens per second */
  tokensPerSecond: number;
  /** Time to first token in ms */
  timeToFirstToken: number;
  /** Reliability score (0-1) */
  reliability: number;
}

/**
 * Selection context for provider/model selection
 */
export interface SelectionContext {
  /** Request priority */
  priority?: 'low' | 'normal' | 'high' | 'critical';
  /** Required capabilities */
  requiredCapabilities?: Partial<ModelCapabilities>;
  /** Maximum acceptable latency */
  maxLatency?: number;
  /** Maximum acceptable cost */
  maxCost?: number;
  /** User tier */
  userTier?: 'free' | 'basic' | 'premium' | 'enterprise';
  /** Request metadata */
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Feature Flags
// ============================================================================

/**
 * Feature flags configuration
 */
export interface FeatureFlags {
  /** Enable/disable streaming */
  streaming?: boolean;
  /** Enable/disable function calling */
  functionCalling?: boolean;
  /** Enable/disable vision support */
  vision?: boolean;
  /** Enable/disable audio support */
  audio?: boolean;
  /** Enable/disable caching */
  caching?: boolean;
  /** Enable/disable rate limiting */
  rateLimiting?: boolean;
  /** Enable/disable monitoring */
  monitoring?: boolean;
  /** Enable/disable A/B testing */
  abTesting?: boolean;
  /** Enable/disable collaborative features */
  collaboration?: boolean;
  /** Enable/disable export functionality */
  export?: boolean;
  /** Enable/disable analytics */
  analytics?: boolean;
  /** Custom feature flags */
  custom?: Record<string, boolean>;
}

// ============================================================================
// Security Configuration
// ============================================================================

/**
 * Security configuration
 */
export interface SecurityConfig {
  /** Authentication configuration */
  authentication?: {
    /** Authentication type */
    type: 'jwt' | 'api-key' | 'oauth' | 'custom';
    /** Token validation */
    validation?: {
      /** Validate token expiry */
      validateExpiry?: boolean;
      /** Validate token signature */
      validateSignature?: boolean;
      /** Validate token issuer */
      validateIssuer?: boolean;
      /** Valid issuers */
      validIssuers?: string[];
    };
  };
  /** Authorization configuration */
  authorization?: {
    /** Enable RBAC */
    rbac?: boolean;
    /** Enable ABAC */
    abac?: boolean;
    /** Default permissions */
    defaultPermissions?: string[];
    /** Permission inheritance */
    inheritance?: boolean;
  };
  /** Content filtering */
  contentFiltering?: {
    /** Enable input filtering */
    filterInput?: boolean;
    /** Enable output filtering */
    filterOutput?: boolean;
    /** Blocked patterns */
    blockedPatterns?: RegExp[];
    /** Sensitive data detection */
    sensitiveDataDetection?: boolean;
    /** PII redaction */
    piiRedaction?: boolean;
  };
  /** Encryption configuration */
  encryption?: {
    /** Encrypt at rest */
    atRest?: boolean;
    /** Encrypt in transit */
    inTransit?: boolean;
    /** Encryption algorithm */
    algorithm?: 'AES-256' | 'RSA' | 'custom';
    /** Key management */
    keyManagement?: 'local' | 'kms' | 'hsm';
  };
  /** Audit logging */
  audit?: {
    /** Enable audit logging */
    enabled?: boolean;
    /** Log level */
    level?: 'minimal' | 'standard' | 'detailed' | 'verbose';
    /** Events to log */
    events?: string[];
    /** Retention period in days */
    retentionDays?: number;
  };
}

// ============================================================================
// Monitoring Configuration
// ============================================================================

/**
 * Monitoring configuration
 */
export interface MonitoringConfig {
  /** Enable monitoring */
  enabled?: boolean;
  /** Metrics collection */
  metrics?: {
    /** Collect performance metrics */
    performance?: boolean;
    /** Collect usage metrics */
    usage?: boolean;
    /** Collect error metrics */
    errors?: boolean;
    /** Collect business metrics */
    business?: boolean;
    /** Custom metrics */
    custom?: Array<{
      name: string;
      type: 'counter' | 'gauge' | 'histogram';
      labels?: string[];
    }>;
  };
  /** Logging configuration */
  logging?: {
    /** Log level */
    level?: 'debug' | 'info' | 'warn' | 'error';
    /** Log format */
    format?: 'json' | 'text';
    /** Log destinations */
    destinations?: Array<'console' | 'file' | 'syslog' | 'remote'>;
    /** Structured logging */
    structured?: boolean;
  };
  /** Tracing configuration */
  tracing?: {
    /** Enable tracing */
    enabled?: boolean;
    /** Sampling rate (0-1) */
    samplingRate?: number;
    /** Trace exporters */
    exporters?: Array<'jaeger' | 'zipkin' | 'otlp' | 'console'>;
    /** Service name */
    serviceName?: string;
  };
  /** Alerting configuration */
  alerting?: {
    /** Enable alerting */
    enabled?: boolean;
    /** Alert channels */
    channels?: Array<'email' | 'slack' | 'webhook' | 'pagerduty'>;
    /** Alert rules */
    rules?: AlertRule[];
  };
}

/**
 * Alert rule definition
 */
export interface AlertRule {
  /** Rule name */
  name: string;
  /** Condition */
  condition: string;
  /** Threshold */
  threshold: number;
  /** Time window in seconds */
  window: number;
  /** Severity */
  severity: 'low' | 'medium' | 'high' | 'critical';
  /** Actions */
  actions: string[];
}

// ============================================================================
// Rate Limiting Configuration
// ============================================================================

/**
 * Rate limiting configuration
 */
export interface RateLimitingConfig {
  /** Enable rate limiting */
  enabled?: boolean;
  /** Default limits */
  defaults?: RateLimits;
  /** Per-tier limits */
  tiers?: Record<string, RateLimits>;
  /** Per-model limits */
  models?: Record<string, RateLimits>;
  /** Bypass configuration */
  bypass?: {
    /** Bypass for certain IPs */
    ips?: string[];
    /** Bypass for certain users */
    users?: string[];
    /** Bypass for certain API keys */
    apiKeys?: string[];
  };
  /** Rate limit headers */
  headers?: {
    /** Include rate limit headers */
    include?: boolean;
    /** Header prefix */
    prefix?: string;
  };
}

/**
 * Rate limits definition
 */
export interface RateLimits {
  /** Requests per minute */
  requestsPerMinute?: number;
  /** Requests per hour */
  requestsPerHour?: number;
  /** Requests per day */
  requestsPerDay?: number;
  /** Tokens per minute */
  tokensPerMinute?: number;
  /** Tokens per hour */
  tokensPerHour?: number;
  /** Concurrent requests */
  concurrentRequests?: number;
  /** Burst allowance */
  burst?: number;
}

// ============================================================================
// Caching Configuration
// ============================================================================

/**
 * Caching configuration
 */
export interface CachingConfig {
  /** Enable caching */
  enabled?: boolean;
  /** Cache provider */
  provider?: 'memory' | 'redis' | 'memcached' | 'dynamodb' | 'custom';
  /** Cache strategies */
  strategies?: {
    /** Response caching */
    responses?: CacheStrategy;
    /** Embedding caching */
    embeddings?: CacheStrategy;
    /** Tool result caching */
    toolResults?: CacheStrategy;
    /** Model caching */
    models?: CacheStrategy;
  };
  /** Cache configuration */
  config?: {
    /** Maximum cache size in MB */
    maxSize?: number;
    /** Maximum entries */
    maxEntries?: number;
    /** Default TTL in seconds */
    defaultTtl?: number;
    /** Eviction policy */
    evictionPolicy?: 'lru' | 'lfu' | 'fifo' | 'ttl';
  };
}

/**
 * Cache strategy
 */
export interface CacheStrategy {
  /** Enable for this type */
  enabled?: boolean;
  /** TTL in seconds */
  ttl?: number;
  /** Cache key generator */
  keyGenerator?: (input: unknown) => string;
  /** Invalidation rules */
  invalidation?: {
    /** Invalidate on events */
    events?: string[];
    /** Invalidate after duration */
    maxAge?: number;
    /** Manual invalidation */
    manual?: boolean;
  };
}

// ============================================================================
// Shared Message Types
// ============================================================================

/**
 * Extended message format with platform-specific fields
 */
export interface PlatformMessage {
  /** Message ID */
  id: string;
  /** Message role */
  role: 'system' | 'user' | 'assistant' | 'function' | 'data' | 'tool';
  /** Message content */
  content: string;
  /** Organization ID */
  organizationId?: string;
  /** Project ID */
  projectId?: string;
  /** User ID */
  userId?: string;
  /** Session ID */
  sessionId?: string;
  /** Parent message ID for threading */
  parentId?: string;
  /** Message metadata */
  metadata?: MessageMetadata;
  /** Message annotations */
  annotations?: MessageAnnotation[];
  /** Message feedback */
  feedback?: MessageFeedback;
  /** Created timestamp */
  createdAt: Date;
  /** Updated timestamp */
  updatedAt?: Date;
}

/**
 * Message metadata
 */
export interface MessageMetadata {
  /** Source of the message */
  source?: 'api' | 'ui' | 'webhook' | 'system';
  /** Client information */
  client?: {
    /** Client ID */
    id?: string;
    /** Client version */
    version?: string;
    /** Client platform */
    platform?: string;
  };
  /** Model information */
  model?: {
    /** Model ID */
    id: string;
    /** Model provider */
    provider: string;
    /** Model version */
    version?: string;
  };
  /** Processing information */
  processing?: {
    /** Processing duration */
    duration?: number;
    /** Token usage */
    tokens?: {
      input: number;
      output: number;
      total: number;
    };
    /** Cost */
    cost?: number;
  };
  /** Custom metadata */
  custom?: Record<string, unknown>;
}

/**
 * Message annotation
 */
export interface MessageAnnotation {
  /** Annotation type */
  type: 'entity' | 'sentiment' | 'intent' | 'topic' | 'custom';
  /** Annotation value */
  value: unknown;
  /** Confidence score */
  confidence?: number;
  /** Start position */
  start?: number;
  /** End position */
  end?: number;
  /** Annotation metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Message feedback
 */
export interface MessageFeedback {
  /** Rating */
  rating?: number;
  /** Thumbs up/down */
  thumbs?: 'up' | 'down';
  /** Feedback text */
  text?: string;
  /** Feedback categories */
  categories?: string[];
  /** Feedback timestamp */
  timestamp: Date;
  /** User who provided feedback */
  userId?: string;
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * Standard error response
 */
export interface ErrorResponse {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Error details */
  details?: unknown;
  /** Error timestamp */
  timestamp: Date;
  /** Request ID for tracking */
  requestId?: string;
  /** Suggested action */
  suggestion?: string;
  /** Documentation link */
  documentationUrl?: string;
  /** Is recoverable */
  recoverable?: boolean;
  /** Retry after (seconds) */
  retryAfter?: number;
}

/**
 * Error severity levels
 */
export type ErrorSeverity = 'low' | 'medium' | 'high' | 'critical';

/**
 * Error categories
 */
export type ErrorCategory = 
  | 'authentication'
  | 'authorization'
  | 'validation'
  | 'rate-limit'
  | 'provider'
  | 'network'
  | 'timeout'
  | 'configuration'
  | 'internal';

// ============================================================================
// Event Types
// ============================================================================

/**
 * Base event interface
 */
export interface BaseEvent {
  /** Event ID */
  id: string;
  /** Event type */
  type: string;
  /** Event timestamp */
  timestamp: Date;
  /** Event source */
  source: string;
  /** Event version */
  version: string;
  /** Event data */
  data: unknown;
  /** Event metadata */
  metadata?: Record<string, unknown>;
}

/**
 * System event
 */
export interface SystemEvent extends BaseEvent {
  /** Event category */
  category: 'lifecycle' | 'configuration' | 'error' | 'warning' | 'info';
  /** Event level */
  level: 'debug' | 'info' | 'warn' | 'error';
  /** Associated component */
  component?: string;
}

/**
 * User event
 */
export interface UserEvent extends BaseEvent {
  /** User ID */
  userId: string;
  /** Session ID */
  sessionId?: string;
  /** Action performed */
  action: string;
  /** Action result */
  result?: 'success' | 'failure';
  /** Event context */
  context?: Record<string, unknown>;
}

// ============================================================================
// Utility Types
// ============================================================================

/**
 * Pagination parameters
 */
export interface PaginationParams {
  /** Page number (1-based) */
  page?: number;
  /** Page size */
  pageSize?: number;
  /** Cursor for cursor-based pagination */
  cursor?: string;
  /** Sort field */
  sortBy?: string;
  /** Sort order */
  sortOrder?: 'asc' | 'desc';
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  /** Data items */
  data: T[];
  /** Pagination metadata */
  pagination: {
    /** Current page */
    page: number;
    /** Page size */
    pageSize: number;
    /** Total items */
    total: number;
    /** Total pages */
    totalPages: number;
    /** Has next page */
    hasNext: boolean;
    /** Has previous page */
    hasPrevious: boolean;
    /** Next cursor */
    nextCursor?: string;
    /** Previous cursor */
    previousCursor?: string;
  };
}

/**
 * Filter operators
 */
export type FilterOperator = 
  | 'eq'      // equals
  | 'ne'      // not equals
  | 'gt'      // greater than
  | 'gte'     // greater than or equal
  | 'lt'      // less than
  | 'lte'     // less than or equal
  | 'in'      // in array
  | 'nin'     // not in array
  | 'like'    // pattern match
  | 'between' // between two values
  | 'exists'  // field exists
  | 'empty';  // field is empty

/**
 * Filter definition
 */
export interface Filter {
  /** Field to filter */
  field: string;
  /** Filter operator */
  operator: FilterOperator;
  /** Filter value */
  value: unknown;
  /** Logical operator for combining */
  logical?: 'and' | 'or';
}

/**
 * Query parameters
 */
export interface QueryParams {
  /** Filters */
  filters?: Filter[];
  /** Search query */
  search?: string;
  /** Fields to include */
  fields?: string[];
  /** Fields to exclude */
  exclude?: string[];
  /** Expand related entities */
  expand?: string[];
  /** Pagination */
  pagination?: PaginationParams;
}

/**
 * Batch operation request
 */
export interface BatchRequest<T = unknown> {
  /** Batch ID */
  id: string;
  /** Operations to perform */
  operations: Array<{
    /** Operation ID */
    id: string;
    /** Operation method */
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    /** Operation path */
    path: string;
    /** Operation body */
    body?: T;
    /** Operation headers */
    headers?: Record<string, string>;
  }>;
  /** Batch options */
  options?: {
    /** Stop on first error */
    stopOnError?: boolean;
    /** Execute in parallel */
    parallel?: boolean;
    /** Maximum parallel operations */
    maxParallel?: number;
  };
}

/**
 * Batch operation response
 */
export interface BatchResponse<T = unknown> {
  /** Batch ID */
  id: string;
  /** Operation results */
  results: Array<{
    /** Operation ID */
    id: string;
    /** Status code */
    status: number;
    /** Response body */
    body?: T;
    /** Error if failed */
    error?: ErrorResponse;
  }>;
  /** Summary statistics */
  summary: {
    /** Total operations */
    total: number;
    /** Successful operations */
    succeeded: number;
    /** Failed operations */
    failed: number;
    /** Duration in ms */
    duration: number;
  };
}

// ============================================================================
// Export Constants
// ============================================================================

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG = {
  MAX_TOKENS: 4096,
  DEFAULT_TEMPERATURE: 0.7,
  DEFAULT_TOP_P: 1,
  DEFAULT_TIMEOUT: 30000,
  DEFAULT_RETRY_ATTEMPTS: 3,
  DEFAULT_CACHE_TTL: 3600,
  DEFAULT_RATE_LIMIT: 60,
  DEFAULT_PAGE_SIZE: 20,
} as const;

/**
 * Supported languages for multi-language support
 */
export const SUPPORTED_LANGUAGES = [
  'en', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'zh', 'ja', 'ko', 'ar', 'hi'
] as const;

/**
 * Content types for message attachments
 */
export const CONTENT_TYPES = {
  TEXT: 'text/plain',
  HTML: 'text/html',
  MARKDOWN: 'text/markdown',
  JSON: 'application/json',
  PDF: 'application/pdf',
  IMAGE: 'image/*',
  AUDIO: 'audio/*',
  VIDEO: 'video/*',
} as const;

// ============================================================================
// Additional Types from Prompt 01_02
// ============================================================================

/**
 * Provider enum
 */
export enum AIProvider {
  OpenAI = 'openai',
  Anthropic = 'anthropic',
  Azure = 'azure'
}

/**
 * Global AI configuration
 */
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

/**
 * Provider configuration for shared types
 */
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

/**
 * Error types for better error handling
 */
export interface AIError extends Error {
  code: 'PROVIDER_ERROR' | 'RATE_LIMIT' | 'INVALID_RESPONSE' | 'TIMEOUT';
  provider?: AIProvider;
  retryable: boolean;
  details?: any;
}