/**
 * Intelligence Service Implementation
 * Main service that orchestrates all AI/ML capabilities
 */

import { IIntelligenceService, type IntelligenceConfig } from './intelligence.service.interface';
import { SessionService } from './session.service';
import { LLMService } from './llm.service';
import { IntentAnalysisService } from './intent-analysis.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { RecommendationService } from './recommendation.service';
import { SynthesisService } from './synthesis.service';
import { ContextManager } from '../core/context-manager';
import { getLangGraphStateManager, type LangGraphStateManager } from '../core/langgraph-state-manager';
import { ResponseCache } from '../utils/response-cache';
import { getLLMConfig } from '../config/llm.config';
import type {
  ProcessRequestDto,
  ProcessResponseDto,
  ProcessStreamResponseDto,
  IntentAnalysisRequestDto,
  IntentAnalysisResponseDto,
  RecommendationRequestDto,
  RecommendationResponseDto,
  SynthesisRequestDto,
  SynthesisResponseDto,
  CapabilitiesResponseDto,
} from '../dto';
import log from 'encore.dev/log';

export class IntelligenceService implements IIntelligenceService {
  private sessionService: SessionService;
  private llmService: LLMService;
  private intentService: IntentAnalysisService;
  private patternService: PatternRecognitionService;
  private recommendationService: RecommendationService;
  private synthesisService: SynthesisService;
  private contextManager: ContextManager;
  private cache: ResponseCache<any>;
  private config: IntelligenceConfig;
  private langGraphStateManager: LangGraphStateManager;
  private initialized = false;
  private requestCount = 0;
  private errorCount = 0;

  constructor() {
    this.sessionService = new SessionService();
    this.llmService = new LLMService();
    this.intentService = new IntentAnalysisService();
    this.patternService = new PatternRecognitionService();
    this.recommendationService = new RecommendationService();
    this.synthesisService = new SynthesisService();
    this.contextManager = new ContextManager();
    this.cache = new ResponseCache();
    this.langGraphStateManager = getLangGraphStateManager();

    this.config = this.getDefaultConfig();
    this.initialize();
  }

  /**
   * Initialize the service with default configuration
   */
  private async initialize(): Promise<void> {
    try {
      log.info('Initializing Intelligence Service', {
        provider: this.config.provider,
        features: this.config.features,
      });

      // Validate LLM configuration
      const llmConfig = getLLMConfig();
      if (!llmConfig.anthropic.apiKey && !llmConfig.openai.apiKey) {
        log.warn('No LLM API keys configured - service will run in limited mode');
      }

      // Test LLM connectivity
      try {
        await this.llmService.healthCheck();
        log.info('LLM services health check passed');
      } catch (error) {
        log.warn('LLM health check failed', { error });
      }

      this.initialized = true;
      log.info('Intelligence Service initialized successfully');
    } catch (error) {
      log.error('Failed to initialize Intelligence Service', { error });
      throw error;
    }
  }

  /**
   * Process a conversational request through the intelligence layer
   */
  async processRequest(request: ProcessRequestDto): Promise<ProcessResponseDto> {
    const startTime = Date.now();
    this.requestCount++;

    try {
      if (!this.initialized) {
        throw new Error('Intelligence Service not initialized');
      }

      log.info('Processing intelligence request', {
        sessionId: request.session_id,
        organizationId: request.organization_id,
        userId: request.user_id,
        conversationStep: request.conversation_step,
        messageLength: request.message.length,
      });

      // Get or create session
      const session = await this.sessionService.getSession(request.session_id);
      if (!session) {
        await this.sessionService.createSession(
          request.session_id,
          request.organization_id,
          request.user_id,
          request.context
        );
      }

      // Update session activity
      await this.sessionService.updateActivity(request.session_id);

      // Get conversation context
      const context = await this.contextManager.getContext(
        request.session_id,
        request.user_id,
        request.organization_id
      );

      // Add user message to context
      await this.contextManager.addMessage(request.session_id, {
        role: 'user',
        content: request.message,
        timestamp: new Date().toISOString(),
      });

      // Process through LangGraph workflow
      log.info("🚀 Processing with LangGraph workflow", {
        sessionId: request.session_id,
        messageLength: request.message.length
      });

      const response = await this.langGraphStateManager.processRequest(
        request.session_id,
        request.user_id,
        request.organization_id,
        request
      );

      // Add assistant response to context
      await this.contextManager.addMessage(request.session_id, {
        role: 'assistant',
        content: response.message,
        timestamp: new Date().toISOString(),
      });

      // Update session with final context
      await this.sessionService.updateSession(request.session_id, {
        context: {
          ...context.entities,
          conversation_step: response.conversation_context.step,
          last_intent: response.conversation_context.intent,
          confidence: response.conversation_context.confidence,
        },
      });

      const processingTime = Date.now() - startTime;

      log.info('✅ LangGraph request processed successfully', {
        sessionId: request.session_id,
        intent: response.conversation_context.intent,
        confidence: response.conversation_context.confidence,
        action: response.action,
        processingTime,
      });

      return response;
    } catch (error) {
      this.errorCount++;
      const processingTime = Date.now() - startTime;

      log.error('Intelligence request processing failed', {
        sessionId: request.session_id,
        error: error instanceof Error ? error.message : String(error),
        processingTime,
      });

      // Return graceful fallback response
      return this.generateFallbackResponse(request, error);
    }
  }

  /**
   * Process a streaming conversational request through the intelligence layer
   */
  async processStreamingRequest(request: ProcessRequestDto): Promise<ProcessStreamResponseDto> {
    const startTime = Date.now();
    this.requestCount++;
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    try {
      if (!this.initialized) {
        throw new Error('Intelligence Service not initialized');
      }

      // Log workflow context if present
      const hasCurrentWorkflow = !!request.context?.currentWorkflow;

      log.info('Processing streaming intelligence request', {
        sessionId: request.session_id,
        organizationId: request.organization_id,
        userId: request.user_id,
        conversationStep: request.conversation_step,
        messageLength: request.message.length,
        hasCurrentWorkflow,
        currentWorkflowId: request.context?.currentWorkflow?.workflowId,
        currentWorkflowName: request.context?.currentWorkflow?.metadata?.name,
        requestId,
      });

      // Get or create session
      const session = await this.sessionService.getSession(request.session_id);
      if (!session) {
        await this.sessionService.createSession(
          request.session_id,
          request.organization_id,
          request.user_id,
          request.context
        );
      }

      // Update session activity
      await this.sessionService.updateActivity(request.session_id);

      // Get conversation context
      const context = await this.contextManager.getContext(
        request.session_id,
        request.user_id,
        request.organization_id
      );

      // Add user message to context
      await this.contextManager.addMessage(request.session_id, {
        role: 'user',
        content: request.message,
        timestamp: new Date().toISOString(),
      });

      // Process through LangGraph streaming workflow
      log.info("🚀 Processing streaming with LangGraph workflow", {
        sessionId: request.session_id,
        messageLength: request.message.length,
        requestId
      });

      const streamResponse = await this.langGraphStateManager.processStreamingRequest(
        request.session_id,
        request.user_id,
        request.organization_id,
        request
      );

      return streamResponse;
    } catch (error) {
      this.errorCount++;
      const processingTime = Date.now() - startTime;

      log.error('Streaming intelligence request processing failed', {
        sessionId: request.session_id,
        error: error instanceof Error ? error.message : String(error),
        processingTime,
        requestId,
      });

      // Return error as streaming response
      const errorStream = this.generateErrorStream(request, error, requestId, startTime);

      return {
        stream: errorStream,
        sessionId: request.session_id,
        requestId,
        metadata: {
          startTime,
          userId: request.user_id,
          organizationId: request.organization_id,
        },
      };
    }
  }



  /**
   * Analyze user intent from natural language input
   */
  async analyzeIntent(request: IntentAnalysisRequestDto): Promise<IntentAnalysisResponseDto> {
    return this.intentService.analyzeIntent(request);
  }

  /**
   * Generate workflow recommendations based on requirements
   */
  async generateRecommendations(request: RecommendationRequestDto): Promise<RecommendationResponseDto> {
    return this.recommendationService.generateRecommendations(request);
  }

  /**
   * Synthesize multi-modal responses combining conversation, analytics, and workflows
   */
  async synthesizeResponse(request: SynthesisRequestDto): Promise<SynthesisResponseDto> {
    return this.synthesisService.synthesizeResponse(request);
  }

  /**
   * Get service capabilities and limitations
   */
  async getCapabilities(): Promise<CapabilitiesResponseDto> {
    const llmHealth = await this.llmService.healthCheck();

    return {
      features: [
        'conversational_ai',
        'intent_analysis',
        'workflow_generation',
        'pattern_recognition',
        'analytics_integration',
        'multi_modal_response',
        'state_management',
        'context_awareness',
      ],
      models: [
        llmHealth.anthropic ? 'claude-3-5-sonnet' : null,
        llmHealth.openai ? 'gpt-4-turbo' : null,
      ].filter(Boolean) as string[],
      limitations: {
        max_context_length: 100000,
        supported_languages: ['en'],
        rate_limits: { requests_per_minute: 60 },
        max_concurrent_sessions: 1000,
      },
      version: '1.0.0',
    };
  }

  /**
   * Check if the service is healthy and ready to process requests
   */
  async healthCheck(): Promise<{ healthy: boolean; details?: any }> {
    try {
      const [llmHealth, sessionHealth] = await Promise.all([
        this.llmService.healthCheck(),
        this.checkSessionHealth(),
      ]);

      const healthy = (llmHealth.anthropic || llmHealth.openai) && sessionHealth;

      return {
        healthy,
        details: {
          llm: llmHealth,
          sessions: {
            healthy: sessionHealth,
            activeCount: await this.sessionService.getActiveSessionCount(),
          },
          langraph_sessions: {
            activeCount: this.langGraphStateManager.getActiveCount(),
          },
          context: {
            activeCount: this.contextManager.getActiveContextCount(),
          },
          cache: {
            stats: this.cache.getStats(),
          },
          service: {
            initialized: this.initialized,
            requestCount: this.requestCount,
            errorCount: this.errorCount,
            errorRate: this.requestCount > 0 ? this.errorCount / this.requestCount : 0,
          },
        },
      };
    } catch (error) {
      return {
        healthy: false,
        details: {
          error: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  /**
   * Helper methods
   */
  private async checkSessionHealth(): Promise<boolean> {
    try {
      const activeCount = await this.sessionService.getActiveSessionCount();
      return activeCount >= 0; // Basic health check
    } catch (error) {
      return false;
    }
  }

  private getDefaultConfig(): IntelligenceConfig {
    return {
      provider: 'anthropic',
      timeout: 30000,
      retries: 3,
      temperature: 0.7,
      maxTokens: 12000, // Increased from 4096 to allow proper conversation context
      features: {
        intentAnalysis: true,
        workflowGeneration: true,
        analyticsIntegration: true,
        multiModalResponse: true,
      },
    };
  }

  /**
   * Legacy helper method for compatibility with existing recommendation code
   */
  private async generateRecommendationsForContext(context: any, request: ProcessRequestDto): Promise<Array<Record<string, any>>> {
    try {
      const recommendationRequest: RecommendationRequestDto = {
        requirements: context.requirements || {},
        similar_workflows: [],
        user_context: context.entities || {},
        organization_id: request.organization_id,
      };

      const recommendations = await this.recommendationService.generateRecommendations(recommendationRequest);
      return recommendations.recommendations || [];
    } catch (error) {
      log.warn('Failed to generate recommendations', { error });
      return [];
    }
  }

  private generateFallbackResponse(request: ProcessRequestDto, error: any): ProcessResponseDto {
    return {
      message: 'I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question or provide more specific details?',
      action: 'error',
      conversation_context: {
        step: 'error',
        intent: 'unknown',
        confidence: 0.1,
      },
      ready_to_deploy: false,
    };
  }

  private generateErrorStream(request: ProcessRequestDto, error: any, requestId: string, startTime: number): AsyncIterableIterator<any> {
    return (async function* () {
      yield {
        delta: '',
        content: 'I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question or provide more specific details?',
        finished: true,
        processingTime: Date.now() - startTime,
        action: 'error',
        conversation_context: {
          step: 'error',
          intent: 'unknown',
          confidence: 0.1,
        },
        ready_to_deploy: false,
        finishReason: 'error',
      };
    })();
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    try {
      // Cleanup all services
      this.llmService.cleanup();
      this.intentService.cleanup();
      this.patternService.cleanup();
      this.recommendationService.cleanup();
      this.synthesisService.cleanup();
      this.cache.cleanup();
      this.contextManager.cleanup();
      this.langGraphStateManager.dispose();

      log.info('Intelligence Service cleanup completed');
    } catch (error) {
      log.error('Error during Intelligence Service cleanup', { error });
    }
  }
}

// Export singleton instance
let intelligenceServiceInstance: IntelligenceService | null = null;

export function getIntelligenceService(): IntelligenceService {
  if (!intelligenceServiceInstance) {
    intelligenceServiceInstance = new IntelligenceService();
  }
  return intelligenceServiceInstance;
}
