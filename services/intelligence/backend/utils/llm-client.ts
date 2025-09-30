/**
 * LLM Client Utility
 * Handles communication with Claude and OpenAI APIs with fallback logic and streaming support
 */

import Anthropic from '@anthropic-ai/sdk';
import { AzureOpenAI } from 'openai';
import type { Stream } from 'openai/streaming';
import { getLLMConfig, LLMError, LLM_ERRORS, type LLMConfig } from '../config/llm.config';
import log from 'encore.dev/log';

export interface LLMRequest {
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
  }>;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  userId?: string;
  sessionId?: string;
  stream?: boolean;
}

export interface LLMResponse {
  content: string;
  model: string;
  provider: 'anthropic' | 'openai';
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  finishReason: string;
  requestId: string;
}

export interface LLMStreamChunk {
  content: string;
  delta: string;
  model: string;
  provider: 'anthropic' | 'openai';
  finished: boolean;
  finishReason?: string;
  requestId: string;
}

export interface LLMStreamResponse {
  stream: AsyncIterableIterator<LLMStreamChunk>;
  model: string;
  provider: 'anthropic' | 'openai';
  requestId: string;
}

export class LLMClient {
  private anthropic: Anthropic;
  private openai: AzureOpenAI;
  private config: LLMConfig;

  constructor() {
    this.config = getLLMConfig();
    
    // Debug logging for configuration
    log.info('LLM Client Configuration', {
      anthropicApiKeySet: !!this.config.anthropic.apiKey,
      openaiApiKeySet: !!this.config.openai.apiKey,
      openaiApiType: this.config.openai.apiType,
      openaiEndpoint: this.config.openai.endpoint,
      openaiApiVersion: this.config.openai.apiVersion,
      openaiDeployment: this.config.openai.deploymentName,
      streamingEnabled: this.config.streaming.enabled,
    });
    
    // Initialize Anthropic client
    this.anthropic = new Anthropic({
      apiKey: this.config.anthropic.apiKey,
      timeout: this.config.anthropic.timeout,
    });

    // Initialize Azure OpenAI client
    this.openai = new AzureOpenAI({
      apiKey: this.config.openai.apiKey,
      apiVersion: this.config.openai.apiVersion,
      endpoint: this.config.openai.endpoint,
      timeout: this.config.openai.timeout,
      maxRetries: this.config.openai.retries,
    });
    
    log.info('Azure OpenAI Client Initialized', {
      endpoint: this.config.openai.endpoint,
      apiVersion: this.config.openai.apiVersion,
      deployment: this.config.openai.deploymentName,
      hasApiKey: !!this.config.openai.apiKey,
    });
  }

  /**
   * Generate completion with primary provider and fallback
   */
  async generateCompletion(request: LLMRequest): Promise<LLMResponse | LLMStreamResponse> {
    const { primaryProvider, fallbackProvider } = this.config.fallback;
    
    // Check if streaming is requested and enabled
    const isStreaming = request.stream && this.config.streaming.enabled;
    
    try {
      // Try primary provider first
      if (primaryProvider === 'anthropic') {
        return isStreaming ? await this.generateStreamWithAnthropic(request) : await this.generateWithAnthropic(request);
      } else {
        return isStreaming ? await this.generateStreamWithOpenAI(request) : await this.generateWithOpenAI(request);
      }
    } catch (error) {
      log.warn('Primary LLM provider failed, trying fallback', {
        primary: primaryProvider,
        fallback: fallbackProvider,
        error: error instanceof Error ? error.message : String(error),
      });

      if (!this.config.fallback.enabled) {
        throw error;
      }

      try {
        // Try fallback provider
        if (fallbackProvider === 'anthropic') {
          return isStreaming ? await this.generateStreamWithAnthropic(request) : await this.generateWithAnthropic(request);
        } else {
          return isStreaming ? await this.generateStreamWithOpenAI(request) : await this.generateWithOpenAI(request);
        }
      } catch (fallbackError) {
        log.error('Both primary and fallback LLM providers failed', {
          primary: primaryProvider,
          fallback: fallbackProvider,
          primaryError: error instanceof Error ? error.message : String(error),
          fallbackError: fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
        });
        
        throw new LLMError(
          LLM_ERRORS.FALLBACK_FAILED,
          'All LLM providers failed',
          'both',
          false,
          fallbackError instanceof Error ? fallbackError : new Error(String(fallbackError))
        );
      }
    }
  }

  /**
   * Generate streaming completion with primary provider and fallback
   */
  async generateStreamingCompletion(request: LLMRequest): Promise<LLMStreamResponse> {
    const streamRequest = { ...request, stream: true };
    const result = await this.generateCompletion(streamRequest);
    
    if ('stream' in result) {
      return result;
    } else {
      throw new LLMError(
        LLM_ERRORS.PROVIDER_ERROR,
        'Streaming not supported or enabled',
        'unknown',
        false
      );
    }
  }

  /**
   * Generate completion using Anthropic Claude
   */
  private async generateWithAnthropic(request: LLMRequest): Promise<LLMResponse> {
    try {
      const messages = request.messages.map(msg => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      }));

      const systemPrompt = request.systemPrompt || this.getDefaultSystemPrompt();

      const response = await this.retryWithBackoff(async () => {
        return await this.anthropic.messages.create({
          model: this.config.anthropic.model,
          max_tokens: request.maxTokens || this.config.anthropic.maxTokens,
          temperature: request.temperature || this.config.anthropic.temperature,
          top_p: this.config.anthropic.topP,
          system: systemPrompt,
          messages: messages,
          stream: false,
        });
      }, this.config.anthropic.retries, 'anthropic');

      const content = response.content[0];
      if (content.type !== 'text') {
        throw new LLMError(
          LLM_ERRORS.INVALID_REQUEST,
          'Received non-text response from Anthropic',
          'anthropic',
          false
        );
      }

      return {
        content: content.text,
        model: response.model,
        provider: 'anthropic',
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          totalTokens: response.usage.input_tokens + response.usage.output_tokens,
        },
        finishReason: response.stop_reason || 'unknown',
        requestId: response.id,
      };
    } catch (error) {
      const anthropicError = error as any;
      
      if (anthropicError?.status === 429) {
        throw new LLMError(LLM_ERRORS.RATE_LIMIT, 'Anthropic rate limit exceeded', 'anthropic', true, error as Error);
      }
      
      if (anthropicError?.status === 400 && anthropicError?.error?.type === 'invalid_request_error') {
        throw new LLMError(LLM_ERRORS.INVALID_REQUEST, anthropicError.error.message, 'anthropic', false, error as Error);
      }
      
      if (anthropicError?.code === 'context_length_exceeded') {
        throw new LLMError(LLM_ERRORS.CONTEXT_LENGTH_EXCEEDED, 'Context length exceeded', 'anthropic', false, error as Error);
      }

      throw new LLMError(LLM_ERRORS.PROVIDER_ERROR, `Anthropic API error: ${anthropicError?.message || 'Unknown error'}`, 'anthropic', true, error as Error);
    }
  }

  /**
   * Generate streaming completion using Anthropic Claude
   */
  private async generateStreamWithAnthropic(request: LLMRequest): Promise<LLMStreamResponse> {
    try {
      const messages = request.messages.map(msg => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      }));

      const systemPrompt = request.systemPrompt || this.getDefaultSystemPrompt();

      const stream = await this.retryWithBackoff(async () => {
        return await this.anthropic.messages.create({
          model: this.config.anthropic.model,
          max_tokens: request.maxTokens || this.config.anthropic.maxTokens,
          temperature: request.temperature || this.config.anthropic.temperature,
          top_p: this.config.anthropic.topP,
          system: systemPrompt,
          messages: messages,
          stream: true,
        });
      }, this.config.anthropic.retries, 'anthropic');

      const requestId = `anthropic-stream-${Date.now()}`;
      let accumulatedContent = '';

      const streamIterator = async function* () {
        try {
          for await (const event of stream) {
            if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
              const delta = event.delta.text;
              accumulatedContent += delta;

              yield {
                content: accumulatedContent,
                delta: delta,
                model: 'claude', // Anthropic doesn't provide model in streaming events
                provider: 'anthropic' as const,
                finished: false,
                requestId,
              };
            } else if (event.type === 'message_stop') {
              yield {
                content: accumulatedContent,
                delta: '',
                model: 'claude',
                provider: 'anthropic' as const,
                finished: true,
                finishReason: 'stop',
                requestId,
              };
              break;
            }
          }
        } catch (error) {
          throw new LLMError(
            LLM_ERRORS.PROVIDER_ERROR,
            `Anthropic streaming error: ${error instanceof Error ? error.message : 'Unknown error'}`,
            'anthropic',
            true,
            error as Error
          );
        }
      };

      return {
        stream: streamIterator(),
        model: this.config.anthropic.model,
        provider: 'anthropic',
        requestId,
      };
    } catch (error) {
      const anthropicError = error as any;
      
      if (anthropicError?.status === 429) {
        throw new LLMError(LLM_ERRORS.RATE_LIMIT, 'Anthropic rate limit exceeded', 'anthropic', true, error as Error);
      }
      
      if (anthropicError?.status === 400 && anthropicError?.error?.type === 'invalid_request_error') {
        throw new LLMError(LLM_ERRORS.INVALID_REQUEST, anthropicError.error.message, 'anthropic', false, error as Error);
      }
      
      if (anthropicError?.code === 'context_length_exceeded') {
        throw new LLMError(LLM_ERRORS.CONTEXT_LENGTH_EXCEEDED, 'Context length exceeded', 'anthropic', false, error as Error);
      }

      throw new LLMError(LLM_ERRORS.PROVIDER_ERROR, `Anthropic API error: ${anthropicError?.message || 'Unknown error'}`, 'anthropic', true, error as Error);
    }
  }

  /**
   * Generate completion using Azure OpenAI
   */
  private async generateWithOpenAI(request: LLMRequest): Promise<LLMResponse> {
    try {
      let messages = [...request.messages];
      const maxTokens = request.maxTokens || this.config.openai.maxTokens;
      
      // Add system prompt as first message
      if (request.systemPrompt) {
        messages.unshift({
          role: 'system',
          content: request.systemPrompt,
        });
      } else {
        messages.unshift({
          role: 'system',
          content: this.getDefaultSystemPrompt(),
        });
      }
      
      const response = await this.retryWithBackoff(async () => {
        return await this.openai.chat.completions.create({
          model: this.config.openai.deploymentName || this.config.openai.model,
          messages: messages as any,
          max_tokens: maxTokens,
          temperature: request.temperature || this.config.openai.temperature,
          top_p: this.config.openai.topP,
          user: request.userId,
          stream: false,
        });
      }, this.config.openai.retries, 'openai');

      const choice = response.choices[0];
      if (!choice?.message?.content) {
        throw new LLMError(
          LLM_ERRORS.INVALID_REQUEST,
          'Received empty response from Azure OpenAI',
          'openai',
          false
        );
      }

      return {
        content: choice.message.content,
        model: response.model,
        provider: 'openai',
        usage: {
          inputTokens: response.usage?.prompt_tokens || 0,
          outputTokens: response.usage?.completion_tokens || 0,
          totalTokens: response.usage?.total_tokens || 0,
        },
        finishReason: choice.finish_reason || 'unknown',
        requestId: response.id,
      };
    } catch (error) {
      const openaiError = error as any;
      
      if (openaiError?.status === 429) {
        throw new LLMError(LLM_ERRORS.RATE_LIMIT, 'Azure OpenAI rate limit exceeded', 'openai', true, error as Error);
      }
      
      if (openaiError?.status === 400) {
        throw new LLMError(LLM_ERRORS.INVALID_REQUEST, openaiError?.message || 'Invalid request', 'openai', false, error as Error);
      }
      
      if (openaiError?.code === 'context_length_exceeded') {
        throw new LLMError(LLM_ERRORS.CONTEXT_LENGTH_EXCEEDED, 'Context length exceeded', 'openai', false, error as Error);
      }

      throw new LLMError(LLM_ERRORS.PROVIDER_ERROR, `Azure OpenAI API error: ${openaiError?.message || 'Unknown error'}`, 'openai', true, error as Error);
    }
  }

  /**
   * Generate streaming completion using Azure OpenAI
   */
  private async generateStreamWithOpenAI(request: LLMRequest): Promise<LLMStreamResponse> {
    try {
      let messages = [...request.messages];
      const maxTokens = request.maxTokens || this.config.openai.maxTokens;
      
      // Add system prompt as first message
      if (request.systemPrompt) {
        messages.unshift({
          role: 'system',
          content: request.systemPrompt,
        });
      } else {
        messages.unshift({
          role: 'system',
          content: this.getDefaultSystemPrompt(),
        });
      }
      
      const stream = await this.retryWithBackoff(async () => {
        return await this.openai.chat.completions.create({
          model: this.config.openai.deploymentName || this.config.openai.model,
          messages: messages as any,
          max_tokens: maxTokens,
          temperature: request.temperature || this.config.openai.temperature,
          top_p: this.config.openai.topP,
          user: request.userId,
          stream: true,
        });
      }, this.config.openai.retries, 'openai');

      const requestId = `azure-stream-${Date.now()}`;
      let accumulatedContent = '';

      const streamIterator = async function* () {
        try {
          for await (const chunk of stream) {
            const choice = chunk.choices[0];
            if (!choice) continue;

            const delta = choice.delta?.content || '';
            accumulatedContent += delta;

            const finished = choice.finish_reason !== null;
            
            yield {
              content: accumulatedContent,
              delta: delta,
              model: chunk.model,
              provider: 'openai' as const,
              finished,
              finishReason: choice.finish_reason || undefined,
              requestId,
            };

            if (finished) break;
          }
        } catch (error) {
          throw new LLMError(
            LLM_ERRORS.PROVIDER_ERROR,
            `Azure OpenAI streaming error: ${error instanceof Error ? error.message : 'Unknown error'}`,
            'openai',
            true,
            error as Error
          );
        }
      };

      return {
        stream: streamIterator(),
        model: this.config.openai.deploymentName || this.config.openai.model,
        provider: 'openai',
        requestId,
      };
    } catch (error) {
      const openaiError = error as any;
      
      if (openaiError?.status === 429) {
        throw new LLMError(LLM_ERRORS.RATE_LIMIT, 'Azure OpenAI rate limit exceeded', 'openai', true, error as Error);
      }
      
      if (openaiError?.status === 400) {
        throw new LLMError(LLM_ERRORS.INVALID_REQUEST, openaiError?.message || 'Invalid request', 'openai', false, error as Error);
      }
      
      if (openaiError?.code === 'context_length_exceeded') {
        throw new LLMError(LLM_ERRORS.CONTEXT_LENGTH_EXCEEDED, 'Context length exceeded', 'openai', false, error as Error);
      }

      throw new LLMError(LLM_ERRORS.PROVIDER_ERROR, `Azure OpenAI API error: ${openaiError?.message || 'Unknown error'}`, 'openai', true, error as Error);
    }
  }

  /**
   * Retry logic with exponential backoff
   */
  private async retryWithBackoff<T>(
    operation: () => Promise<T>,
    maxRetries: number,
    provider: string
  ): Promise<T> {
    let lastError: Error;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        
        // Don't retry on certain errors
        if (error instanceof LLMError && !error.retryable) {
          throw error;
        }

        // Don't retry on last attempt
        if (attempt === maxRetries) {
          break;
        }

        // Calculate backoff delay: 1s, 2s, 4s, 8s...
        const backoffDelay = Math.min(1000 * Math.pow(2, attempt), 30000);
        
        log.warn(`LLM request failed, retrying in ${backoffDelay}ms`, {
          provider,
          attempt: attempt + 1,
          maxRetries,
          error: error instanceof Error ? error.message : String(error),
        });

        await this.delay(backoffDelay);
      }
    }

    throw lastError!;
  }

  /**
   * Utility method for delays
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Default system prompt for the intelligence service
   */
  private getDefaultSystemPrompt(): string {
    return `You are an intelligent workflow assistant that helps users create, analyze, and optimize business processes. You have access to conversation context, analytics data, and workflow specifications.

Your capabilities include:
- Analyzing user intent and extracting entities
- Generating workflow recommendations
- Synthesizing responses that combine conversation, analytics, and workflow data
- Providing contextual guidance and next steps

Always be helpful, precise, and focused on the user's workflow and process automation needs. When uncertain, ask clarifying questions to better understand requirements.`;
  }

  /**
   * Health check for LLM providers
   */
  async healthCheck(): Promise<{ anthropic: boolean; openai: boolean }> {
    const results = { anthropic: false, openai: false };

    // Check Anthropic
    try {
      await this.anthropic.messages.create({
        model: this.config.anthropic.model,
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Hello' }],
        stream: false,
      });
      results.anthropic = true;
    } catch (error) {
      log.warn('Anthropic health check failed', { error: error instanceof Error ? error.message : String(error) });
    }

    // Check Azure OpenAI
    try {
      await this.openai.chat.completions.create({
        model: this.config.openai.deploymentName || this.config.openai.model,
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Hello' }],
        stream: false,
      });
      results.openai = true;
    } catch (error) {
      log.warn('Azure OpenAI health check failed', { error: error instanceof Error ? error.message : String(error) });
    }

    return results;
  }
}

// Singleton instance
let llmClientInstance: LLMClient | null = null;

export function getLLMClient(): LLMClient {
  if (!llmClientInstance) {
    llmClientInstance = new LLMClient();
  }
  return llmClientInstance;
}