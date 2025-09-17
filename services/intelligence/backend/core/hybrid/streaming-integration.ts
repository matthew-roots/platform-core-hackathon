/**
 * Streaming Integration Layer
 * 
 * Seamlessly integrates hybrid controller with existing SSE and multi-level streaming
 * without disrupting current functionality.
 */

import log from "encore.dev/log";
import { HybridController, EnrichedMessage } from "./hybrid-controller";
import { MultiLevelStreamManager, StreamPacket, StreamLevel, StreamEventType } from "../streaming/multi-level-stream";
import type { ProcessRequestDto, ProcessStreamChunkDto } from "../../dto";
import type { EnhancedState } from "../state/enhanced-state";

/**
 * Integration configuration
 */
export interface IntegrationConfig {
  enableKnowledgeGraph: boolean;
  enrichmentTimeout: number; // ms
  persistAsync: boolean;
  streamContextPackets: boolean;
}

/**
 * Default configuration
 */
const DEFAULT_CONFIG: IntegrationConfig = {
  enableKnowledgeGraph: true,
  enrichmentTimeout: 100, // 100ms max for enrichment to not delay streaming
  persistAsync: true,
  streamContextPackets: true,
};

/**
 * Streaming Integration Service
 */
export class StreamingIntegration {
  private hybridController: HybridController;
  private config: IntegrationConfig;
  
  constructor(
    hybridController: HybridController = new HybridController(),
    config: Partial<IntegrationConfig> = {}
  ) {
    this.hybridController = hybridController;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }
  
  /**
   * Enhance existing stream with knowledge graph context
   * This wraps the existing stream without modifying its behavior
   */
  async* enhanceStream(
    originalStream: AsyncGenerator<ProcessStreamChunkDto>,
    request: ProcessRequestDto
  ): AsyncGenerator<ProcessStreamChunkDto> {
    const startTime = performance.now();
    let enrichedMessage: EnrichedMessage | null = null;
    let enrichmentComplete = false;
    
    // Start enrichment async with timeout
    const enrichmentPromise = this.enrichWithTimeout(
      request.message,
      request.session_id,
      request.tenant_id,
      request.user_id
    );
    
    // Handle enrichment completion
    enrichmentPromise.then(enriched => {
      enrichedMessage = enriched;
      enrichmentComplete = true;
      log.debug("Enrichment completed", {
        sessionId: request.session_id,
        enrichmentTime: performance.now() - startTime,
        hasContext: !!enriched
      });
    }).catch(error => {
      enrichmentComplete = true;
      log.warn("Enrichment failed, continuing without context", {
        sessionId: request.session_id,
        error: error instanceof Error ? error.message : String(error)
      });
    });
    
    // Stream context packet if enabled and enrichment is fast enough
    if (this.config.streamContextPackets) {
      // Wait briefly for enrichment (non-blocking)
      await this.waitBriefly(20); // 20ms wait
      
      if (enrichedMessage) {
        yield this.createContextChunk(enrichedMessage, request.session_id);
      }
    }
    
    // Stream original chunks with optional enhancement
    let chunkCount = 0;
    let fullResponse = "";
    
    for await (const chunk of originalStream) {
      // Add enrichment metadata if available
      if (enrichedMessage && 'metadata' in chunk && chunk.metadata) {
        (chunk as any).metadata = {
          ...(chunk as any).metadata,
          contextEnriched: true,
          topic: enrichedMessage.topic,
          confidence: enrichedMessage.confidence
        };
      }
      
      // Collect response for persistence
      if (chunk.content) {
        fullResponse += chunk.content;
      }
      
      yield chunk;
      chunkCount++;
    }
    
    // Persist interaction async after streaming completes
    if (this.config.persistAsync && enrichedMessage && fullResponse) {
      this.persistInteractionAsync(enrichedMessage, fullResponse, {
        chunkCount,
        streamingTime: performance.now() - startTime,
        enrichmentComplete
      });
    }
    
    log.info("Enhanced streaming completed", {
      sessionId: request.session_id,
      chunkCount,
      enrichmentComplete,
      totalTime: performance.now() - startTime
    });
  }
  
  /**
   * Integrate with multi-level streaming
   */
  async enhanceMultiLevelStream(
    streamManager: MultiLevelStreamManager,
    request: ProcessRequestDto
  ): Promise<EnrichedMessage | null> {
    if (!this.config.enableKnowledgeGraph) {
      return null;
    }
    
    try {
      // Enrich message
      const enriched = await this.enrichWithTimeout(
        request.message,
        request.session_id,
        request.tenant_id,
        request.user_id
      );
      
      // Emit enrichment as state update through existing stream manager
      if (enriched && streamManager) {
        const contextPacket: StreamPacket = {
          id: `enrich-${Date.now()}`,
          sessionId: request.session_id,
          level: StreamLevel.STATE,
          type: StreamEventType.DATA,
          data: {
            type: "context_enrichment",
            topic: enriched.topic,
            confidence: enriched.confidence,
            entityCount: enriched.entities.size,
            historyLength: enriched.conversationHistory.length,
            patternsMatched: enriched.patterns.length
          },
          metadata: {
            timestamp: new Date().toISOString(),
            sequence: 0,
            priority: 100,
            agent: "hybrid-controller"
          }
        };
        
        await streamManager.emit(contextPacket);
      }
      
      return enriched;
    } catch (error) {
      log.error("Failed to enhance multi-level stream", {
        sessionId: request.session_id,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }
  
  /**
   * Create context for existing state
   */
  async enrichState(
    state: EnhancedState,
    sessionId: string,
    tenantId: string,
    userId: string
  ): Promise<EnhancedState> {
    if (!this.config.enableKnowledgeGraph) {
      return state;
    }
    
    try {
      // Get the latest message from state
      const latestMessage = state.messages?.[state.messages.length - 1]?.content || "";
      
      // Enrich with knowledge graph
      const enriched = await this.enrichWithTimeout(
        latestMessage,
        sessionId,
        tenantId,
        userId
      );
      
      if (enriched) {
        // Enhance state with context
        return {
          ...state,
          context: {
            ...state.context,
            knowledgeGraph: {
              topic: enriched.topic,
              confidence: enriched.confidence,
              entities: Array.from(enriched.entities.keys()),
              patterns: enriched.patterns.map(p => p.id || p.type),
              historyLength: enriched.conversationHistory.length
            }
          },
          metadata: {
            ...state.metadata,
            enriched: true,
            enrichmentTimestamp: new Date().toISOString()
          }
        };
      }
    } catch (error) {
      log.warn("Failed to enrich state", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
    }
    
    return state;
  }
  
  // Private helper methods
  
  private async enrichWithTimeout(
    message: string,
    sessionId: string,
    tenantId: string,
    userId: string
  ): Promise<EnrichedMessage | null> {
    return Promise.race([
      this.hybridController.enrichMessage(message, sessionId, tenantId, userId),
      new Promise<null>((resolve) => 
        setTimeout(() => resolve(null), this.config.enrichmentTimeout)
      )
    ]);
  }
  
  private createContextChunk(
    enrichedMessage: EnrichedMessage,
    sessionId: string
  ): ProcessStreamChunkDto {
    return {
      type: "context",
      content: null,
      metadata: {
        sessionId,
        timestamp: new Date().toISOString(),
        context: {
          topic: enrichedMessage.topic,
          confidence: enrichedMessage.confidence,
          entityCount: enrichedMessage.entities.size,
          historyLength: enrichedMessage.conversationHistory.length,
          patternsMatched: enrichedMessage.patterns.length,
          hasEmbeddings: !!enrichedMessage.embeddings
        }
      },
      done: false
    };
  }
  
  private async persistInteractionAsync(
    enrichedMessage: EnrichedMessage,
    response: string,
    metadata: any
  ): Promise<void> {
    // Fire and forget - don't await
    this.hybridController.persistInteraction(enrichedMessage, response, metadata)
      .catch(error => {
        log.error("Failed to persist interaction", {
          sessionId: enrichedMessage.sessionId,
          error: error instanceof Error ? error.message : String(error)
        });
      });
  }
  
  private async waitBriefly(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Export singleton instance with default config
export const streamingIntegration = new StreamingIntegration();