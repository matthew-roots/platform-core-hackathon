/**
 * Enhanced Intelligence Service with Knowledge Graph Integration
 * 
 * Extends the existing intelligence service with conversational memory
 * via the knowledge graph while maintaining full backward compatibility
 * and preserving all SSE/streaming functionality.
 */

import log from "encore.dev/log";
import { getIntelligenceService } from "./intelligence.service";
import type { IntelligenceService } from "./intelligence.service.interface";
import { streamingIntegration } from "../core/hybrid/streaming-integration";
import { hybridController } from "../core/hybrid/hybrid-controller";
import type { ProcessRequestDto, ProcessResponseDto, ProcessStreamChunkDto, ProcessStreamResponseDto } from "../dto";
import type { EnrichedMessage } from "../core/hybrid/hybrid-controller";

/**
 * Configuration for enhanced intelligence features
 */
export interface EnhancedConfig {
  enableKnowledgeGraph: boolean;
  enablePatternLearning: boolean;
  enableTopicTracking: boolean;
  maxEnrichmentLatency: number; // ms
}

/**
 * Enhanced Intelligence Service
 * 
 * Wraps the existing intelligence service to add knowledge graph
 * context management without modifying the original implementation.
 */
export class EnhancedIntelligenceService implements IntelligenceService {
  private baseService: IntelligenceService;
  private config: EnhancedConfig;
  private enrichmentCache: Map<string, EnrichedMessage> = new Map();
  
  constructor(config: Partial<EnhancedConfig> = {}) {
    this.baseService = getIntelligenceService();
    this.config = {
      enableKnowledgeGraph: true,
      enablePatternLearning: true,
      enableTopicTracking: true,
      maxEnrichmentLatency: 100,
      ...config
    };
  }
  
  /**
   * Process request with enhanced context management
   */
  async processRequest(request: ProcessRequestDto): Promise<ProcessResponseDto> {
    const startTime = performance.now();
    
    // Run enrichment in parallel with base processing
    const enrichmentPromise = this.config.enableKnowledgeGraph
      ? this.enrichRequest(request)
      : Promise.resolve(null);
    
    // Process through base service
    const response = await this.baseService.processRequest(request);
    
    // Wait for enrichment (with timeout)
    const enriched = await Promise.race([
      enrichmentPromise,
      new Promise<EnrichedMessage | null>(resolve => 
        setTimeout(() => resolve(null), this.config.maxEnrichmentLatency)
      )
    ]);
    
    // Enhance response with context if available
    if (enriched) {
      response.conversation_context = {
        ...response.conversation_context,
        topic: enriched.topic,
        confidence: Math.max(response.conversation_context.confidence, enriched.confidence),
        enriched: true
      };
      
      // Store enrichment for pattern learning
      if (this.config.enablePatternLearning) {
        this.learnFromInteraction(enriched, response);
      }
      
      log.info("Request processed with knowledge graph enrichment", {
        sessionId: request.session_id,
        topic: enriched.topic,
        confidence: enriched.confidence,
        processingTime: performance.now() - startTime
      });
    }
    
    return response;
  }
  
  /**
   * Stream request with enhanced context injection
   */
  async *streamRequest(
    request: ProcessRequestDto
  ): AsyncGenerator<ProcessStreamChunkDto> {
    const startTime = performance.now();
    
    // Start enrichment early
    const enrichmentPromise = this.config.enableKnowledgeGraph
      ? this.enrichRequest(request)
      : Promise.resolve(null);
    
    // Get base stream
    const baseStream = this.baseService.streamRequest(request);
    
    // Wait briefly for enrichment
    const enriched = await Promise.race([
      enrichmentPromise,
      new Promise<EnrichedMessage | null>(resolve => 
        setTimeout(() => resolve(null), 50) // 50ms max wait
      )
    ]);
    
    // Inject context chunk if enrichment completed quickly
    if (enriched && this.config.enableKnowledgeGraph) {
      yield {
        type: "context",
        content: null,
        metadata: {
          sessionId: request.session_id,
          timestamp: new Date().toISOString(),
          topic: enriched.topic,
          confidence: enriched.confidence,
          entityCount: enriched.entities.size,
          contextReady: true
        },
        done: false
      };
    }
    
    // Stream enhanced chunks
    let fullResponse = "";
    for await (const chunk of baseStream) {
      // Collect response for persistence
      if (chunk.content) {
        fullResponse += chunk.content;
      }
      
      // Add enrichment metadata if available
      if (enriched && chunk.metadata) {
        chunk.metadata = {
          ...chunk.metadata,
          topic: enriched.topic,
          contextEnriched: true
        };
      }
      
      yield chunk;
    }
    
    // Persist interaction after streaming
    if (enriched && fullResponse) {
      await this.persistInteraction(enriched, fullResponse, {
        streamingTime: performance.now() - startTime
      });
    }
    
    log.info("Enhanced streaming completed", {
      sessionId: request.session_id,
      hadEnrichment: !!enriched,
      responseLength: fullResponse.length,
      totalTime: performance.now() - startTime
    });
  }
  
  /**
   * Analyze intent with context awareness
   */
  async analyzeIntent(message: string, context?: any): Promise<any> {
    // Use base service for intent analysis
    const baseIntent = await this.baseService.analyzeIntent(message, context);
    
    // Enhance with historical patterns if available
    if (this.config.enableKnowledgeGraph && context?.sessionId) {
      try {
        const enriched = await hybridController.enrichMessage(
          message,
          context.sessionId,
          context.tenantId || "default",
          context.userId || "unknown"
        );
        
        if (enriched.patterns.length > 0) {
          // Adjust intent confidence based on pattern matches
          baseIntent.confidence = Math.min(
            1.0,
            baseIntent.confidence + (0.1 * enriched.patterns.length)
          );
          
          baseIntent.patterns = enriched.patterns.map(p => p.type || p.id);
        }
      } catch (error) {
        log.warn("Failed to enhance intent analysis", {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
    
    return baseIntent;
  }
  
  /**
   * Recommend workflow with context-aware suggestions
   */
  async recommendWorkflow(context: any): Promise<any> {
    const baseRecommendation = await this.baseService.recommendWorkflow(context);
    
    // Enhance recommendations with knowledge graph insights
    if (this.config.enableKnowledgeGraph && context?.sessionId) {
      try {
        // Get enriched context
        const cacheKey = `${context.sessionId}:${context.tenantId}`;
        const enriched = this.enrichmentCache.get(cacheKey);
        
        if (enriched && enriched.patterns.length > 0) {
          // Add pattern-based recommendations
          const patternRecommendations = enriched.patterns
            .filter(p => p.type === "workflow" || p.type === "process")
            .map(p => ({
              workflowId: p.id,
              confidence: p.confidence || 0.7,
              source: "pattern_matching"
            }));
          
          if (patternRecommendations.length > 0) {
            baseRecommendation.additionalSuggestions = patternRecommendations;
          }
        }
      } catch (error) {
        log.warn("Failed to enhance workflow recommendations", {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
    
    return baseRecommendation;
  }
  
  /**
   * Synthesize response with context awareness
   */
  async synthesizeResponse(components: any[]): Promise<string> {
    return this.baseService.synthesizeResponse(components);
  }
  
  // Private helper methods
  
  private async enrichRequest(request: ProcessRequestDto): Promise<EnrichedMessage | null> {
    try {
      const enriched = await hybridController.enrichMessage(
        request.message,
        request.session_id,
        request.tenant_id,
        request.user_id
      );
      
      // Cache for later use
      const cacheKey = `${request.session_id}:${request.tenant_id}`;
      this.enrichmentCache.set(cacheKey, enriched);
      
      // Clean old cache entries
      if (this.enrichmentCache.size > 100) {
        const firstKey = this.enrichmentCache.keys().next().value;
        this.enrichmentCache.delete(firstKey);
      }
      
      return enriched;
    } catch (error) {
      log.error("Failed to enrich request", {
        sessionId: request.session_id,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }
  
  private async persistInteraction(
    enriched: EnrichedMessage,
    response: string,
    metadata: any
  ): Promise<void> {
    try {
      await hybridController.persistInteraction(enriched, response, {
        ...metadata,
        persistedAt: new Date().toISOString()
      });
    } catch (error) {
      // Don't fail the main flow
      log.error("Failed to persist interaction", {
        sessionId: enriched.sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
  
  private async learnFromInteraction(
    enriched: EnrichedMessage,
    response: ProcessResponseDto
  ): Promise<void> {
    // This would implement pattern learning
    // For now, just log the learning opportunity
    log.debug("Pattern learning opportunity", {
      sessionId: enriched.sessionId,
      topic: enriched.topic,
      action: response.action,
      confidence: response.conversation_context.confidence,
      success: response.ready_to_deploy
    });
  }
  
  /**
   * Process a streaming conversational request through the intelligence layer
   * with knowledge graph enrichment
   */
  async processStreamingRequest(request: ProcessRequestDto): Promise<ProcessStreamResponseDto> {
    const startTime = Date.now();
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      log.info('Processing streaming request with hybrid intelligence', {
        sessionId: request.session_id,
        messageLength: request.message.length,
        requestId,
        hasKnowledgeGraph: this.config.enableKnowledgeGraph,
        hasPatternLearning: this.config.enablePatternLearning
      });
      
      // Enrich the request with knowledge graph context
      const enriched = await this.enrichWithKnowledgeGraph(request);
      
      // Update the request with enriched context
      const enrichedRequest: ProcessRequestDto = {
        ...request,
        context: {
          ...request.context,
          enrichedMessage: enriched.message,
          topic: enriched.topic,
          entities: enriched.entities,
          relatedPatterns: enriched.relatedPatterns,
          confidence: enriched.confidence
        }
      };
      
      // Pass to base intelligence service for streaming processing
      const streamResponse = await this.baseService.processStreamingRequest(enrichedRequest);
      
      // Learn from the interaction asynchronously
      if (this.config.enablePatternLearning && streamResponse.finalContext) {
        // Don't await - let it run in background
        this.learnFromInteraction(enriched, {
          message: streamResponse.finalContext.last_response || '',
          action: streamResponse.finalContext.last_action || 'unknown',
          conversation_context: {
            step: streamResponse.finalContext.conversation_step || 'unknown',
            intent: streamResponse.finalContext.last_intent || 'unknown',
            confidence: enriched.confidence || 0.5
          },
          ready_to_deploy: false
        }).catch(err => {
          log.error('Failed to learn from streaming interaction', { error: err });
        });
      }
      
      return streamResponse;
    } catch (error) {
      log.error('Error processing streaming request with enhanced intelligence', { 
        error,
        sessionId: request.session_id,
        requestId
      });
      
      // Fall back to base service if enhancement fails
      return this.baseService.processStreamingRequest(request);
    }
  }
}

// Factory function to get enhanced service
let enhancedServiceInstance: EnhancedIntelligenceService | null = null;

export function getEnhancedIntelligenceService(
  config?: Partial<EnhancedConfig>
): EnhancedIntelligenceService {
  if (!enhancedServiceInstance) {
    enhancedServiceInstance = new EnhancedIntelligenceService(config);
  }
  return enhancedServiceInstance;
}