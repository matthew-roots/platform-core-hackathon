/**
 * LLM Service
 * Core service for managing LLM interactions with caching and fallback
 */

import { getLLMClient, type LLMRequest, type LLMResponse, type LLMStreamChunk, type LLMStreamResponse } from '../utils/llm-client';
import { ResponseCache } from '../utils/response-cache';
import { TokenCounter } from '../utils/token-counter';
import { PromptTemplates, type PromptContext } from '../core/prompt-templates';
import { LLMError, LLM_ERRORS } from '../config/llm.config';
import log from 'encore.dev/log';

export interface LLMServiceRequest {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  context?: PromptContext;
  cacheKey?: string;
  cacheTtl?: number;
  sessionId?: string;
  userId?: string;
  stream?: boolean;
}

export interface LLMServiceResponse {
  content: string;
  model: string;
  provider: 'anthropic' | 'openai';
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCost: number;
  };
  metadata: {
    requestId: string;
    fromCache: boolean;
    processingTime: number;
    retryCount: number;
    finishReason: string;
  };
}

export interface LLMServiceStreamChunk {
  content: string;
  delta: string;
  model: string;
  provider: 'anthropic' | 'openai';
  finished: boolean;
  finishReason?: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCost: number;
  };
  metadata: {
    requestId: string;
    fromCache: boolean;
    processingTime: number;
    retryCount: number;
  };
}

export interface LLMServiceStreamResponse {
  stream: AsyncIterableIterator<LLMServiceStreamChunk>;
  model: string;
  provider: 'anthropic' | 'openai';
  metadata: {
    requestId: string;
    fromCache: boolean;
    processingTime: number;
    retryCount: number;
  };
}

export interface StructuredLLMResponse<T = any> {
  data: T;
  confidence: number;
  reasoning?: string;
  metadata: LLMServiceResponse['metadata'];
}

export interface StructuredLLMStreamResponse<T = any> {
  stream: AsyncIterableIterator<{
    data: T | null;
    confidence: number;
    reasoning?: string;
    finished: boolean;
    finishReason?: string;
  }>;
  metadata: {
    requestId: string;
    fromCache: boolean;
    processingTime: number;
    retryCount: number;
  };
}

export class LLMService {
  private llmClient = getLLMClient();
  private cache = new ResponseCache<LLMServiceResponse>();
  private requestCount = 0;
  private streamingRequestCount = 0;
  private totalCost = 0;

  /**
   * Generate completion with caching and optimization
   * Supports both streaming and non-streaming modes
   */
  async generateCompletion(request: LLMServiceRequest): Promise<LLMServiceResponse | LLMServiceStreamResponse> {
    if (request.stream) {
      return this.generateStreamingCompletion(request);
    }
    
    return this.generateNonStreamingCompletion(request);
  }

  /**
   * Generate non-streaming completion with caching and optimization
   */
  private async generateNonStreamingCompletion(request: LLMServiceRequest): Promise<LLMServiceResponse> {
    const startTime = Date.now();
    this.requestCount++;

    try {
      // Check cache first
      const cacheKey = request.cacheKey || this.generateCacheKey(request);
      const cached = this.cache.get(cacheKey);
      
      if (cached) {
        log.debug('LLM response served from cache', { 
          cacheKey, 
          sessionId: request.sessionId 
        });
        
        return {
          ...cached,
          metadata: {
            ...cached.metadata,
            fromCache: true,
            processingTime: Date.now() - startTime,
          },
        };
      }

      // Optimize token usage
      const optimizedRequest = await this.optimizeRequest(request);

      // Make LLM request
      const llmRequest: LLMRequest = {
        messages: [
          {
            role: 'user',
            content: optimizedRequest.prompt,
          },
        ],
        systemPrompt: optimizedRequest.systemPrompt,
        temperature: optimizedRequest.temperature || 0.7,
        maxTokens: optimizedRequest.maxTokens || 12000, // Increased default for proper context preservation
        userId: optimizedRequest.userId,
        sessionId: optimizedRequest.sessionId,
      };

      const llmResponse = await this.llmClient.generateCompletion(llmRequest) as LLMResponse;
      
      // Calculate cost
      const estimatedCost = this.calculateCost(llmResponse);
      this.totalCost += estimatedCost;

      const response: LLMServiceResponse = {
        content: llmResponse.content,
        model: llmResponse.model,
        provider: llmResponse.provider,
        usage: {
          ...llmResponse.usage,
          estimatedCost,
        },
        metadata: {
          requestId: llmResponse.requestId,
          fromCache: false,
          processingTime: Date.now() - startTime,
          retryCount: 0,
          finishReason: llmResponse.finishReason,
        },
      };

      // Cache the response
      const cacheTtl = request.cacheTtl || 3600; // 1 hour default
      this.cache.set(cacheKey, response, cacheTtl, {
        sessionId: request.sessionId,
        userId: request.userId,
        provider: llmResponse.provider,
        model: llmResponse.model,
      });

      log.info('LLM completion generated', {
        sessionId: request.sessionId,
        provider: llmResponse.provider,
        model: llmResponse.model,
        inputTokens: llmResponse.usage.inputTokens,
        outputTokens: llmResponse.usage.outputTokens,
        estimatedCost,
        processingTime: response.metadata.processingTime,
      });

      return response;
    } catch (error) {
      log.error('LLM completion failed', {
        sessionId: request.sessionId,
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime,
      });

      throw error;
    }
  }

  /**
   * Generate streaming completion with real-time response chunks
   */
  async generateStreamingCompletion(request: LLMServiceRequest): Promise<LLMServiceStreamResponse> {
    const startTime = Date.now();
    this.streamingRequestCount++;
    
    try {
      // Check cache first - for streaming, we only serve cached final results as non-streaming
      const cacheKey = request.cacheKey || this.generateCacheKey(request);
      const cached = this.cache.get(cacheKey);
      
      if (cached) {
        log.debug('LLM streaming response served from cache as complete response', { 
          cacheKey, 
          sessionId: request.sessionId 
        });
        
        // Convert cached response to streaming format with single complete chunk
        const metadata = {
          requestId: cached.metadata.requestId,
          fromCache: true,
          processingTime: Date.now() - startTime,
          retryCount: 0,
        };

        const streamIterator = async function* () {
          yield {
            content: cached.content,
            delta: cached.content,
            model: cached.model,
            provider: cached.provider,
            finished: true,
            finishReason: cached.metadata.finishReason,
            usage: cached.usage,
            metadata,
          };
        };

        return {
          stream: streamIterator(),
          model: cached.model,
          provider: cached.provider,
          metadata,
        };
      }

      // Optimize token usage
      const optimizedRequest = await this.optimizeRequest(request);

      // Make streaming LLM request
      const llmRequest: LLMRequest = {
        messages: [
          {
            role: 'user',
            content: optimizedRequest.prompt,
          },
        ],
        systemPrompt: optimizedRequest.systemPrompt,
        temperature: optimizedRequest.temperature || 0.7,
        maxTokens: optimizedRequest.maxTokens || 12000, // Increased default for proper context preservation
        userId: optimizedRequest.userId,
        sessionId: optimizedRequest.sessionId,
        stream: true,
      };

      const llmStreamResponse = await this.llmClient.generateStreamingCompletion(llmRequest);
      
      // Track final response for caching and cost calculation
      let finalContent = '';
      let inputTokens = 0;
      let outputTokens = 0;
      let totalTokens = 0;
      let finalFinishReason = 'unknown';
      let estimatedCost = 0;

      const serviceMetadata = {
        requestId: llmStreamResponse.requestId,
        fromCache: false,
        processingTime: Date.now() - startTime,
        retryCount: 0,
      };

      const self = this; // Capture 'this' for use in async generator

      const streamIterator = async function* () {
        try {
          for await (const chunk of llmStreamResponse.stream) {
            finalContent = chunk.content;
            
            // Estimate tokens for final chunk if it's finished
            if (chunk.finished) {
              const tokenEstimate = TokenCounter.estimateTokens(finalContent);
              inputTokens = tokenEstimate.tokens;
              outputTokens = tokenEstimate.tokens;
              totalTokens = inputTokens + outputTokens;
              finalFinishReason = chunk.finishReason || 'unknown';
              
              // Calculate estimated cost
              estimatedCost = self.calculateCostFromTokens(
                inputTokens,
                outputTokens,
                chunk.provider,
                chunk.model
              );
              self.totalCost += estimatedCost;
            }

            const serviceChunk: LLMServiceStreamChunk = {
              content: chunk.content,
              delta: chunk.delta,
              model: chunk.model,
              provider: chunk.provider,
              finished: chunk.finished,
              finishReason: chunk.finishReason,
              usage: chunk.finished ? {
                inputTokens,
                outputTokens,
                totalTokens,
                estimatedCost,
              } : undefined,
              metadata: serviceMetadata,
            };

            yield serviceChunk;

            // Cache final result when stream completes
            if (chunk.finished) {
              const finalResponse: LLMServiceResponse = {
                content: finalContent,
                model: chunk.model,
                provider: chunk.provider,
                usage: {
                  inputTokens,
                  outputTokens,
                  totalTokens,
                  estimatedCost,
                },
                metadata: {
                  requestId: llmStreamResponse.requestId,
                  fromCache: false,
                  processingTime: Date.now() - startTime,
                  retryCount: 0,
                  finishReason: finalFinishReason,
                },
              };

              // Cache the final response
              const cacheTtl = request.cacheTtl || 3600; // 1 hour default
              self.cache.set(cacheKey, finalResponse, cacheTtl, {
                sessionId: request.sessionId,
                userId: request.userId,
                provider: chunk.provider,
                model: chunk.model,
              });

              log.info('LLM streaming completion generated', {
                sessionId: request.sessionId,
                provider: chunk.provider,
                model: chunk.model,
                inputTokens,
                outputTokens,
                estimatedCost,
                processingTime: Date.now() - startTime,
                streaming: true,
              });
            }
          }
        } catch (error) {
          log.error('LLM streaming completion failed during iteration', {
            sessionId: request.sessionId,
            error: error instanceof Error ? error.message : String(error),
            processingTime: Date.now() - startTime,
          });
          throw error;
        }
      };

      return {
        stream: streamIterator(),
        model: llmStreamResponse.model,
        provider: llmStreamResponse.provider,
        metadata: serviceMetadata,
      };
    } catch (error) {
      log.error('LLM streaming completion failed', {
        sessionId: request.sessionId,
        error: error instanceof Error ? error.message : String(error),
        processingTime: Date.now() - startTime,
      });

      throw error;
    }
  }

  /**
   * Generate structured JSON response with validation
   */
  async generateStructuredResponse<T = any>(
    request: LLMServiceRequest,
    schema?: Record<string, any>
  ): Promise<StructuredLLMResponse<T>> {
    try {
      // Add JSON formatting instruction to prompt
      const structuredPrompt = this.addJsonInstructions(request.prompt, schema);
      const structuredRequest = { ...request, prompt: structuredPrompt };

      const response = await this.generateNonStreamingCompletion(structuredRequest);
      
      // Parse JSON response
      const parsed = this.parseJsonResponse<T>(response.content);
      
      return {
        data: parsed.data,
        confidence: parsed.confidence,
        reasoning: parsed.reasoning,
        metadata: response.metadata,
      };
    } catch (error) {
      if (error instanceof LLMError) throw error;
      
      throw new LLMError(
        LLM_ERRORS.INVALID_REQUEST,
        `Failed to generate structured response: ${error instanceof Error ? error.message : String(error)}`,
        undefined,
        true,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Generate streaming structured JSON response with validation
   */
  async generateStructuredStreamResponse<T = any>(
    request: LLMServiceRequest,
    schema?: Record<string, any>
  ): Promise<StructuredLLMStreamResponse<T>> {
    try {
      // Add JSON formatting instruction to prompt
      const structuredPrompt = this.addJsonInstructions(request.prompt, schema);
      const structuredRequest = { ...request, prompt: structuredPrompt, stream: true };

      const streamResponse = await this.generateStreamingCompletion(structuredRequest);
      
      let accumulatedContent = '';
      let latestParsed: T | null = null;
      let confidence = 0;
      let reasoning: string | undefined;

      const structuredStreamIterator = async function* () {
        for await (const chunk of streamResponse.stream) {
          accumulatedContent = chunk.content;
          
          // Try to parse JSON on each chunk if we have content
          if (chunk.content && chunk.content.trim()) {
            try {
              const parsed = JSON.parse(chunk.content);
              latestParsed = parsed;
              confidence = parsed.confidence || 0.8;
              reasoning = parsed.reasoning;
            } catch (parseError) {
              // JSON might be incomplete, continue streaming
              latestParsed = null;
              confidence = 0;
            }
          }

          yield {
            data: latestParsed,
            confidence,
            reasoning,
            finished: chunk.finished,
            finishReason: chunk.finishReason,
          };

          // If stream is finished and we still don't have valid JSON, try final parse
          if (chunk.finished && !latestParsed && accumulatedContent) {
            try {
              const finalParsed = JSON.parse(accumulatedContent);
              yield {
                data: finalParsed,
                confidence: finalParsed.confidence || 0.8,
                reasoning: finalParsed.reasoning,
                finished: true,
                finishReason: chunk.finishReason,
              };
            } catch (finalParseError) {
              // Final attempt with JSON repair
              const jsonMatch = accumulatedContent.match(/\{[\s\S]*\}/);
              if (jsonMatch) {
                try {
                  const repairedParsed = JSON.parse(jsonMatch[0]);
                  yield {
                    data: repairedParsed,
                    confidence: 0.6, // Lower confidence for repaired JSON
                    reasoning: 'JSON was extracted and repaired from response',
                    finished: true,
                    finishReason: chunk.finishReason,
                  };
                } catch (repairError) {
                  throw new LLMError(
                    LLM_ERRORS.INVALID_REQUEST,
                    'Failed to parse JSON response from stream',
                    undefined,
                    false,
                    finalParseError instanceof Error ? finalParseError : new Error(String(finalParseError))
                  );
                }
              } else {
                throw new LLMError(
                  LLM_ERRORS.INVALID_REQUEST,
                  'No valid JSON found in streaming response',
                  undefined,
                  false,
                  finalParseError instanceof Error ? finalParseError : new Error(String(finalParseError))
                );
              }
            }
          }
        }
      };
      
      return {
        stream: structuredStreamIterator(),
        metadata: streamResponse.metadata,
      };
    } catch (error) {
      if (error instanceof LLMError) throw error;
      
      throw new LLMError(
        LLM_ERRORS.INVALID_REQUEST,
        `Failed to generate structured streaming response: ${error instanceof Error ? error.message : String(error)}`,
        undefined,
        true,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Generate completion using specific prompt template
   */
  async generateFromTemplate(
    templateType: 'intent' | 'recommendation' | 'synthesis' | 'general',
    context: PromptContext,
    options: Partial<LLMServiceRequest> = {}
  ): Promise<LLMServiceResponse | LLMServiceStreamResponse> {
    const template = this.getTemplatePrompt(templateType, context);
    
    const request: LLMServiceRequest = {
      prompt: template,
      systemPrompt: PromptTemplates.getSystemPrompt(),
      temperature: 0.7,
      maxTokens: 12000, // Increased default for proper context preservation
      ...options,
      context,
    };

    return this.generateCompletion(request);
  }

  /**
   * Generate streaming completion using specific prompt template
   */
  async generateStreamingFromTemplate(
    templateType: 'intent' | 'recommendation' | 'synthesis' | 'general',
    context: PromptContext,
    options: Partial<LLMServiceRequest> = {}
  ): Promise<LLMServiceStreamResponse> {
    const template = this.getTemplatePrompt(templateType, context);
    
    const request: LLMServiceRequest = {
      prompt: template,
      systemPrompt: PromptTemplates.getSystemPrompt(),
      temperature: 0.7,
      maxTokens: 12000, // Increased default for proper context preservation
      ...options,
      context,
      stream: true,
    };

    return this.generateStreamingCompletion(request);
  }

  /**
   * Batch process multiple requests efficiently
   */
  async batchGenerate(
    requests: LLMServiceRequest[]
  ): Promise<LLMServiceResponse[]> {
    const results: LLMServiceResponse[] = [];
    const batchSize = 5; // Process in small batches to avoid overwhelming the API

    for (let i = 0; i < requests.length; i += batchSize) {
      const batch = requests.slice(i, i + batchSize);
      
      const batchPromises = batch.map(request => 
        this.generateNonStreamingCompletion(request).catch(error => {
          log.error('Batch request failed', { 
            index: i + batch.indexOf(request), 
            error: error instanceof Error ? error.message : String(error) 
          });
          return null;
        })
      );

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.filter(result => result !== null) as LLMServiceResponse[]);

      // Brief pause between batches to respect rate limits
      if (i + batchSize < requests.length) {
        await this.delay(100);
      }
    }

    return results;
  }

  /**
   * Batch process multiple streaming requests efficiently
   */
  async batchGenerateStreaming(
    requests: LLMServiceRequest[]
  ): Promise<LLMServiceStreamResponse[]> {
    const results: LLMServiceStreamResponse[] = [];
    const batchSize = 3; // Smaller batches for streaming to avoid overwhelming resources

    for (let i = 0; i < requests.length; i += batchSize) {
      const batch = requests.slice(i, i + batchSize);
      
      const batchPromises = batch.map(request => 
        this.generateStreamingCompletion({ ...request, stream: true }).catch(error => {
          log.error('Batch streaming request failed', { 
            index: i + batch.indexOf(request), 
            error: error instanceof Error ? error.message : String(error) 
          });
          return null;
        })
      );

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.filter(result => result !== null) as LLMServiceStreamResponse[]);

      // Brief pause between batches to respect rate limits
      if (i + batchSize < requests.length) {
        await this.delay(200); // Slightly longer delay for streaming
      }
    }

    return results;
  }

  /**
   * Generate completion with conversation history
   */
  async generateWithHistory(
    messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
    options: Partial<LLMServiceRequest> = {}
  ): Promise<LLMServiceResponse | LLMServiceStreamResponse> {
    if (options.stream) {
      return this.generateStreamingWithHistory(messages, options);
    }

    const optimizedMessages = TokenCounter.optimizeConversationHistory(
      messages,
      options.maxTokens || 50000
    );

    const llmRequest: LLMRequest = {
      messages: optimizedMessages.map(m => ({
        role: m.role as 'user' | 'assistant' | 'system',
        content: m.content,
      })),
      temperature: options.temperature || 0.7,
      maxTokens: options.maxTokens || 12000, // Increased default for proper context preservation
      userId: options.userId,
      sessionId: options.sessionId,
    };

    const llmResponse = await this.llmClient.generateCompletion(llmRequest) as LLMResponse;
    
    return {
      content: llmResponse.content,
      model: llmResponse.model,
      provider: llmResponse.provider,
      usage: {
        ...llmResponse.usage,
        estimatedCost: this.calculateCost(llmResponse),
      },
      metadata: {
        requestId: llmResponse.requestId,
        fromCache: false,
        processingTime: 0,
        retryCount: 0,
        finishReason: llmResponse.finishReason,
      },
    };
  }

  /**
   * Generate streaming completion with conversation history
   */
  async generateStreamingWithHistory(
    messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
    options: Partial<LLMServiceRequest> = {}
  ): Promise<LLMServiceStreamResponse> {
    const optimizedMessages = TokenCounter.optimizeConversationHistory(
      messages,
      options.maxTokens || 50000
    );

    const llmRequest: LLMRequest = {
      messages: optimizedMessages.map(m => ({
        role: m.role as 'user' | 'assistant' | 'system',
        content: m.content,
      })),
      temperature: options.temperature || 0.7,
      maxTokens: options.maxTokens || 12000, // Increased default for proper context preservation
      userId: options.userId,
      sessionId: options.sessionId,
      stream: true,
    };

    const llmStreamResponse = await this.llmClient.generateStreamingCompletion(llmRequest);
    
    const serviceMetadata = {
      requestId: llmStreamResponse.requestId,
      fromCache: false,
      processingTime: 0,
      retryCount: 0,
    };

    // Transform LLMStreamChunk to LLMServiceStreamChunk
    const transformedStream = async function* () {
      for await (const chunk of llmStreamResponse.stream) {
        const serviceChunk: LLMServiceStreamChunk = {
          content: chunk.content,
          delta: chunk.delta,
          model: chunk.model,
          provider: chunk.provider,
          finished: chunk.finished,
          finishReason: chunk.finishReason,
          metadata: serviceMetadata,
        };
        yield serviceChunk;
      }
    };
    
    // Adapt LLMStreamResponse to LLMServiceStreamResponse by adding metadata
    return {
      stream: transformedStream(),
      model: llmStreamResponse.model,
      provider: llmStreamResponse.provider,
      metadata: serviceMetadata,
    };
  }

  /**
   * Optimize request for token efficiency
   */
  private async optimizeRequest(request: LLMServiceRequest): Promise<LLMServiceRequest> {
    const maxTokens = request.maxTokens || 12000; // Increased default for proper context preservation
    const reserveTokens = 1000; // Reserve for response
    const availableTokens = maxTokens - reserveTokens;

    // Check prompt token count
    const promptTokens = TokenCounter.estimateTokens(request.prompt);
    const systemTokens = request.systemPrompt ? 
      TokenCounter.estimateTokens(request.systemPrompt) : { tokens: 0 };

    const totalInputTokens = promptTokens.tokens + systemTokens.tokens;

    if (totalInputTokens > availableTokens) {
      log.warn('Request exceeds token limit, truncating', {
        promptTokens: promptTokens.tokens,
        systemTokens: systemTokens.tokens,
        availableTokens,
        sessionId: request.sessionId,
      });

      // Truncate prompt while preserving system prompt
      const targetPromptTokens = availableTokens - systemTokens.tokens;
      const truncated = TokenCounter.truncateToTokenLimit(
        request.prompt,
        targetPromptTokens,
        'openai' // Use OpenAI tokenizer as default
      );

      return {
        ...request,
        prompt: truncated,
      };
    }

    return request;
  }

  /**
   * Generate cache key for request
   */
  private generateCacheKey(request: LLMServiceRequest): string {
    const keyData = {
      prompt: request.prompt,
      systemPrompt: request.systemPrompt,
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      // Don't include session/user for broader cache hits
    };

    return this.cache.generateKey(keyData);
  }

  /**
   * Get template prompt based on type and context
   */
  private getTemplatePrompt(
    templateType: 'intent' | 'recommendation' | 'synthesis' | 'general',
    context: PromptContext
  ): string {
    switch (templateType) {
      case 'intent':
        return PromptTemplates.getIntentAnalysisPrompt(context);
      case 'recommendation':
        return PromptTemplates.getRecommendationPrompt(context);
      case 'synthesis':
        return PromptTemplates.getSynthesisPrompt(context);
      default:
        return context.userMessage;
    }
  }

  /**
   * Add JSON formatting instructions to prompt
   */
  private addJsonInstructions(prompt: string, schema?: Record<string, any>): string {
    let instructions = '\n\nPlease respond with valid JSON only. Do not include any other text or explanations outside the JSON object.';
    
    if (schema) {
      instructions += `\n\nExpected JSON schema:\n${JSON.stringify(schema, null, 2)}`;
    }

    return prompt + instructions;
  }

  /**
   * Parse JSON response with error handling
   */
  private parseJsonResponse<T>(content: string): {
    data: T;
    confidence: number;
    reasoning?: string;
  } {
    try {
      // Clean up response content
      let cleanContent = content.trim();
      
      // Remove markdown code blocks if present
      if (cleanContent.startsWith('```json')) {
        cleanContent = cleanContent.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanContent.startsWith('```')) {
        cleanContent = cleanContent.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }

      const parsed = JSON.parse(cleanContent);
      
      return {
        data: parsed,
        confidence: parsed.confidence || 0.8,
        reasoning: parsed.reasoning,
      };
    } catch (parseError) {
      log.warn('Failed to parse JSON response, attempting repair', { content, parseError });
      
      // Try to extract JSON from the response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          return {
            data: parsed,
            confidence: 0.6, // Lower confidence for repaired JSON
            reasoning: 'JSON was extracted and repaired from response',
          };
        } catch (repairError) {
          log.error('JSON repair failed', { content, repairError });
        }
      }

      throw new LLMError(
        LLM_ERRORS.INVALID_REQUEST,
        'Failed to parse JSON response',
        undefined,
        false,
        parseError instanceof Error ? parseError : new Error(String(parseError))
      );
    }
  }

  /**
   * Calculate estimated cost for LLM response
   */
  private calculateCost(response: LLMResponse): number {
    const inputCost = TokenCounter.estimateCost(
      { inputTokens: response.usage.inputTokens, outputTokens: 0, totalTokens: 0 },
      response.provider,
      response.model
    );

    const outputCost = TokenCounter.estimateCost(
      { inputTokens: 0, outputTokens: response.usage.outputTokens, totalTokens: 0 },
      response.provider,
      response.model
    );

    return inputCost + outputCost;
  }

  /**
   * Calculate estimated cost from token counts
   */
  private calculateCostFromTokens(
    inputTokens: number,
    outputTokens: number,
    provider: 'anthropic' | 'openai',
    model: string
  ): number {
    const inputCost = TokenCounter.estimateCost(
      { inputTokens, outputTokens: 0, totalTokens: 0 },
      provider,
      model
    );

    const outputCost = TokenCounter.estimateCost(
      { inputTokens: 0, outputTokens, totalTokens: 0 },
      provider,
      model
    );

    return inputCost + outputCost;
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get service statistics
   */
  getStats(): {
    requestCount: number;
    streamingRequestCount: number;
    totalCost: number;
    cacheStats: any;
    healthStatus: { anthropic: boolean; openai: boolean } | null;
  } {
    return {
      requestCount: this.requestCount,
      streamingRequestCount: this.streamingRequestCount,
      totalCost: this.totalCost,
      cacheStats: this.cache.getStats(),
      healthStatus: null, // Will be populated by health check
    };
  }

  /**
   * Health check for LLM providers
   */
  async healthCheck(): Promise<{ anthropic: boolean; openai: boolean }> {
    try {
      return await this.llmClient.healthCheck();
    } catch (error) {
      log.error('LLM health check failed', { error });
      return { anthropic: false, openai: false };
    }
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
    log.info('LLM service cache cleared');
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.cache.cleanup();
    log.info('LLM service cleanup completed');
  }
}