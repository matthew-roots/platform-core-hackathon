# PROMPT 02_01: Create AI Service Core

**Agent**: api  
**Phase**: 2 - Backend Implementation (Parallel)  
**Priority**: High  

## Objective
Create centralized AI service managing multiple LLM providers with configuration, fallback support, and comprehensive monitoring.

## Context
This service will be the core of the AI SDK implementation, managing provider initialization, model selection, retry logic, and telemetry. It will integrate seamlessly with the Encore.ts service architecture.

**Current State**: The existing system has:
- WebSocket streaming at `services/intelligence/routes/ai-stream.routes.ts` using `api.streamOut`
- LangGraph supervisor and agents making direct OpenAI/Anthropic API calls
- Session management and authentication already implemented

**Goal**: Create a centralized AI service that:
- Provides Vercel AI SDK providers for the agents to use
- Supports the new SSE streaming endpoints at `/intelligence/chat`
- Maintains compatibility with existing authentication and session systems

## Instructions

### 1. Create Core AI Service

**Purpose**: This service will be used by:
- Existing LangGraph agents (Intent, Workflow, Refinement, Validation) for their LLM calls
- New streaming endpoints (`/intelligence/chat`, `/intelligence/assistant`) for SSE responses
- Any future AI features requiring LLM access

Create `services/intelligence/backend/services/ai-core.service.ts`:

```typescript
import { openai } from '@ai-sdk/openai';
import { anthropic } from '@ai-sdk/anthropic';
import { createAzure } from '@ai-sdk/azure';
import { experimental_createProviderRegistry as createProviderRegistry } from 'ai';
import { logger } from '@/lib/logger';
import { metrics } from '@/lib/metrics';
import { cache } from '@/lib/cache';
import { secret } from '~encore/secrets';

// Secrets
const openaiApiKey = secret('OpenAIAPIKey');
const anthropicApiKey = secret('AnthropicAPIKey');
const azureApiKey = secret('AzureOpenAIAPIKey');
const azureEndpoint = secret('AzureOpenAIEndpoint');

export class AIService {
  private static instance: AIService;
  private providers: Map<string, any> = new Map();
  private registry: any;
  private initialized = false;
  
  private constructor() {}
  
  static getInstance(): AIService {
    if (!this.instance) {
      this.instance = new AIService();
    }
    return this.instance;
  }
  
  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    try {
      // Initialize OpenAI provider
      if (openaiApiKey()) {
        this.providers.set('openai', openai({
          apiKey: openaiApiKey(),
          compatibility: 'strict'
        }));
        logger.info('OpenAI provider initialized');
      }
      
      // Initialize Anthropic provider
      if (anthropicApiKey()) {
        this.providers.set('anthropic', anthropic({
          apiKey: anthropicApiKey()
        }));
        logger.info('Anthropic provider initialized');
      }
      
      // Initialize Azure OpenAI provider
      if (azureApiKey() && azureEndpoint()) {
        const azure = createAzure({
          apiKey: azureApiKey(),
          baseURL: `${azureEndpoint()}/openai/deployments`
        });
        this.providers.set('azure', azure);
        logger.info('Azure OpenAI provider initialized');
      }
      
      // Create provider registry for automatic routing
      this.registry = createProviderRegistry({
        openai: this.providers.get('openai'),
        anthropic: this.providers.get('anthropic'),
        azure: this.providers.get('azure')
      });
      
      this.initialized = true;
      logger.info('AI Service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize AI Service', { error });
      throw error;
    }
  }
  
  /**
   * Get provider by name with fallback support
   */
  getProvider(preferredProvider?: string): any {
    if (!this.initialized) {
      throw new Error('AI Service not initialized');
    }
    
    // Try preferred provider first
    if (preferredProvider && this.providers.has(preferredProvider)) {
      return this.providers.get(preferredProvider);
    }
    
    // Fallback order: OpenAI -> Anthropic -> Azure
    const fallbackOrder = ['openai', 'anthropic', 'azure'];
    for (const provider of fallbackOrder) {
      if (this.providers.has(provider)) {
        if (preferredProvider) {
          logger.warn(`Falling back from ${preferredProvider} to ${provider}`);
          metrics.increment('ai.provider.fallback', { 
            from: preferredProvider, 
            to: provider 
          });
        }
        return this.providers.get(provider);
      }
    }
    
    throw new Error('No AI providers available');
  }
  
  /**
   * Get model with provider resolution
   */
  getModel(modelString?: string) {
    const defaultModels = {
      openai: 'gpt-4-turbo-preview',
      anthropic: 'claude-3-opus-20240229',
      azure: 'gpt-4-turbo'
    };
    
    if (!modelString) {
      // Use default based on available provider
      const provider = this.getProvider();
      const providerName = this.getProviderName(provider);
      modelString = defaultModels[providerName];
    }
    
    // Parse provider from model string (e.g., "openai:gpt-4")
    if (modelString.includes(':')) {
      const [providerName, model] = modelString.split(':');
      const provider = this.getProvider(providerName);
      return provider(model);
    }
    
    // Determine provider from model name
    if (modelString.startsWith('gpt')) {
      return this.getProvider('openai')(modelString);
    } else if (modelString.startsWith('claude')) {
      return this.getProvider('anthropic')(modelString);
    }
    
    // Default to first available provider
    return this.getProvider()(modelString);
  }
  
  /**
   * Execute with retry and fallback
   */
  async executeWithRetry<T>(
    fn: (provider: any) => Promise<T>,
    options: {
      maxRetries?: number;
      preferredProvider?: string;
      fallbackProviders?: string[];
    } = {}
  ): Promise<T> {
    const maxRetries = options.maxRetries || 3;
    const providers = [
      options.preferredProvider,
      ...(options.fallbackProviders || ['openai', 'anthropic', 'azure'])
    ].filter(Boolean);
    
    let lastError: Error;
    
    for (const providerName of providers) {
      const provider = this.getProvider(providerName);
      if (!provider) continue;
      
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const startTime = Date.now();
          const result = await fn(provider);
          
          // Track success metrics
          metrics.timing('ai.request.duration', Date.now() - startTime, {
            provider: providerName,
            attempt
          });
          metrics.increment('ai.request.success', { provider: providerName });
          
          return result;
        } catch (error) {
          lastError = error;
          logger.warn(`AI request failed`, {
            provider: providerName,
            attempt,
            error: error.message
          });
          
          // Track failure metrics
          metrics.increment('ai.request.failure', {
            provider: providerName,
            attempt,
            errorCode: error.code || 'unknown'
          });
          
          // Check if error is retryable
          if (!this.isRetryableError(error)) {
            throw error;
          }
          
          // Exponential backoff
          if (attempt < maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
        }
      }
    }
    
    throw lastError || new Error('All providers failed');
  }
  
  /**
   * Check if error is retryable
   */
  private isRetryableError(error: any): boolean {
    if (error.isRetryable) return true;
    
    const retryableCodes = [
      'rate_limit_exceeded',
      'timeout',
      'internal_server_error',
      'service_unavailable'
    ];
    
    return retryableCodes.includes(error.code) ||
           error.statusCode >= 500 ||
           error.statusCode === 429;
  }
  
  /**
   * Get provider name from instance
   */
  private getProviderName(provider: any): string {
    for (const [name, instance] of this.providers.entries()) {
      if (instance === provider) return name;
    }
    return 'unknown';
  }
  
  /**
   * Get usage statistics
   */
  async getUsageStats(): Promise<any> {
    const stats = {
      providers: {},
      totalRequests: 0,
      totalTokens: 0,
      averageLatency: 0
    };
    
    // Aggregate metrics from cache
    const cachedStats = await cache.get('ai:usage:stats');
    if (cachedStats) {
      return JSON.parse(cachedStats);
    }
    
    // Calculate fresh stats (expensive operation)
    // This would query your metrics store
    
    // Cache for 5 minutes
    await cache.set('ai:usage:stats', JSON.stringify(stats), 300);
    
    return stats;
  }
  
  /**
   * Health check for all providers
   */
  async healthCheck(): Promise<Record<string, boolean>> {
    const health: Record<string, boolean> = {};
    
    for (const [name, provider] of this.providers.entries()) {
      try {
        // Simple test request
        await provider('gpt-3.5-turbo').doGenerate({
          prompt: 'test',
          maxTokens: 1
        });
        health[name] = true;
      } catch (error) {
        health[name] = false;
        logger.error(`Provider health check failed: ${name}`, { error });
      }
    }
    
    return health;
  }
}

// Export singleton instance
export const aiService = AIService.getInstance();
```

### 2. Create Configuration Service
Create `services/intelligence/backend/services/ai-config.service.ts`:

```typescript
import { z } from 'zod';

const AIConfigSchema = z.object({
  providers: z.object({
    openai: z.object({
      enabled: z.boolean(),
      models: z.array(z.string()),
      defaultModel: z.string(),
      maxTokens: z.number(),
      temperature: z.number()
    }).optional(),
    anthropic: z.object({
      enabled: z.boolean(),
      models: z.array(z.string()),
      defaultModel: z.string(),
      maxTokens: z.number(),
      temperature: z.number()
    }).optional(),
    azure: z.object({
      enabled: z.boolean(),
      deployments: z.array(z.string()),
      defaultDeployment: z.string(),
      apiVersion: z.string()
    }).optional()
  }),
  streaming: z.object({
    enabled: z.boolean(),
    chunkSize: z.number(),
    flushInterval: z.number()
  }),
  caching: z.object({
    enabled: z.boolean(),
    ttl: z.number(),
    maxSize: z.number()
  }),
  rateLimiting: z.object({
    enabled: z.boolean(),
    requestsPerMinute: z.number(),
    tokensPerMinute: z.number()
  })
});

export class AIConfigService {
  private config: z.infer<typeof AIConfigSchema>;
  
  constructor() {
    this.loadConfig();
  }
  
  private loadConfig() {
    // Load from environment variables or config file
    this.config = {
      providers: {
        openai: {
          enabled: process.env.OPENAI_ENABLED === 'true',
          models: ['gpt-4-turbo-preview', 'gpt-4', 'gpt-3.5-turbo'],
          defaultModel: 'gpt-4-turbo-preview',
          maxTokens: 4096,
          temperature: 0.7
        },
        anthropic: {
          enabled: process.env.ANTHROPIC_ENABLED === 'true',
          models: ['claude-3-opus-20240229', 'claude-3-sonnet-20240229'],
          defaultModel: 'claude-3-opus-20240229',
          maxTokens: 4096,
          temperature: 0.7
        },
        azure: {
          enabled: process.env.AZURE_ENABLED === 'true',
          deployments: ['gpt-4-turbo', 'gpt-35-turbo'],
          defaultDeployment: 'gpt-4-turbo',
          apiVersion: '2024-02-15-preview'
        }
      },
      streaming: {
        enabled: true,
        chunkSize: 1024,
        flushInterval: 100
      },
      caching: {
        enabled: true,
        ttl: 3600,
        maxSize: 100
      },
      rateLimiting: {
        enabled: true,
        requestsPerMinute: 60,
        tokensPerMinute: 90000
      }
    };
    
    // Validate configuration
    AIConfigSchema.parse(this.config);
  }
  
  getConfig() {
    return this.config;
  }
  
  getProviderConfig(provider: string) {
    return this.config.providers[provider];
  }
  
  isProviderEnabled(provider: string): boolean {
    return this.config.providers[provider]?.enabled || false;
  }
}

export const aiConfig = new AIConfigService();
```

### 3. Create Telemetry Service
Create `services/intelligence/backend/services/ai-telemetry.service.ts`:

```typescript
export class AITelemetryService {
  private spans: Map<string, any> = new Map();
  
  startSpan(name: string, attributes?: Record<string, any>) {
    const span = {
      name,
      startTime: Date.now(),
      attributes: attributes || {},
      events: []
    };
    
    const spanId = crypto.randomUUID();
    this.spans.set(spanId, span);
    
    return spanId;
  }
  
  addEvent(spanId: string, event: string, attributes?: any) {
    const span = this.spans.get(spanId);
    if (span) {
      span.events.push({
        name: event,
        timestamp: Date.now(),
        attributes
      });
    }
  }
  
  endSpan(spanId: string, status: 'success' | 'error' = 'success') {
    const span = this.spans.get(spanId);
    if (!span) return;
    
    span.endTime = Date.now();
    span.duration = span.endTime - span.startTime;
    span.status = status;
    
    // Send to telemetry backend
    this.sendTelemetry(span);
    
    // Clean up
    this.spans.delete(spanId);
  }
  
  private sendTelemetry(span: any) {
    // Send to your telemetry backend
    logger.info('AI Telemetry', {
      name: span.name,
      duration: span.duration,
      status: span.status,
      attributes: span.attributes
    });
    
    // Also send to metrics
    metrics.timing(`ai.span.${span.name}`, span.duration);
    metrics.increment(`ai.span.${span.name}.${span.status}`);
  }
  
  trackTokenUsage(model: string, promptTokens: number, completionTokens: number) {
    metrics.increment('ai.tokens.prompt', promptTokens, { model });
    metrics.increment('ai.tokens.completion', completionTokens, { model });
    metrics.increment('ai.tokens.total', promptTokens + completionTokens, { model });
    
    // Track costs (example rates)
    const costs = {
      'gpt-4-turbo-preview': { prompt: 0.01, completion: 0.03 },
      'gpt-3.5-turbo': { prompt: 0.0005, completion: 0.0015 },
      'claude-3-opus': { prompt: 0.015, completion: 0.075 }
    };
    
    const modelCost = costs[model] || { prompt: 0, completion: 0 };
    const totalCost = (promptTokens / 1000) * modelCost.prompt + 
                     (completionTokens / 1000) * modelCost.completion;
    
    metrics.gauge('ai.cost.usd', totalCost, { model });
  }
}

export const aiTelemetry = new AITelemetryService();
```

## Success Criteria
- [ ] Service initializes all configured providers
- [ ] Fallback mechanism works correctly
- [ ] Retry logic handles failures gracefully
- [ ] Metrics and telemetry properly tracked
- [ ] Configuration validated on startup
- [ ] Health checks return accurate status

## Testing
```typescript
// Test initialization
await aiService.initialize();
const health = await aiService.healthCheck();
assert(Object.keys(health).length > 0);

// Test model selection
const model = aiService.getModel('gpt-4-turbo-preview');
assert(model !== null);

// Test retry with fallback
const result = await aiService.executeWithRetry(
  async (provider) => {
    // Simulate request
    return { success: true };
  },
  { preferredProvider: 'openai', maxRetries: 2 }
);
assert(result.success === true);
```

## Notes
- Initialize service on application startup
- Monitor provider health continuously
- Implement cost tracking for budget management
- Consider implementing request queuing for rate limits
- Add support for custom models via configuration