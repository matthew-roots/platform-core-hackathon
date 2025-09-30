/**
 * Hybrid Controller with Knowledge Graph Integration
 * 
 * Integrates conversational memory via the knowledge graph MCP server
 * while preserving existing SSE and multi-level streaming functionality.
 * 
 * This controller enhances context management without disrupting the 
 * existing streaming architecture.
 */

import log from "encore.dev/log";
import { StreamLevel } from "../streaming/multi-level-stream";
import type { StreamPacket } from "../streaming/multi-level-stream";
import type { EnhancedState } from "../state/enhanced-state";

// Mock knowledge graph client until the actual service is available
const knowledgeGraph = {
  listGraphs: async (params: any) => ({ data: [] }),
  createGraph: async (params: any) => ({
    data: {
      id: `graph-${Date.now()}`,
      sessionId: params.sessionId,
      graph: { nodes: {}, edges: [] }
    }
  }),
  searchEntities: async (params: any) => ({ data: [] }),
  detectPatterns: async (params: any) => ({ data: [] }),
  semanticSearch: async (params: any) => ({ data: { relationships: [], embeddings: undefined } }),
  createEntity: async (params: any) => ({ data: { id: `entity-${Date.now()}` } }),
  createRelationship: async (params: any) => ({ data: { id: `rel-${Date.now()}` } })
};

// Type for Graph Response (simplified version)
interface GraphResponseDto {
  id: string;
  sessionId: string;
  graph: {
    nodes: Record<string, any>;
    edges: any[];
  };
  metadata?: any;
}

/**
 * Enriched message with knowledge graph context
 */
export interface EnrichedMessage {
  text: string;
  sessionId: string;
  organizationId: string;
  userId: string;
  // Knowledge graph enrichment
  entities: Map<string, any>;
  relationships: any[];
  patterns: any[];
  embeddings?: number[];
  // Context from previous interactions
  conversationHistory: ConversationTurn[];
  topic: string;
  confidence: number;
}

/**
 * Conversation turn stored in knowledge graph
 */
export interface ConversationTurn {
  id: string;
  sessionId: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  metadata?: {
    intent?: string;
    confidence?: number;
    entities?: string[];
    action?: string;
  };
}

/**
 * Hybrid Controller for managing conversation with knowledge graph memory
 */
export class HybridController {
  private graphCache: Map<string, GraphResponseDto> = new Map();
  private embeddingCache: Map<string, number[]> = new Map();

  /**
   * Enrich message with knowledge graph context
   * This runs in parallel with existing processing to minimize latency
   */
  async enrichMessage(
    message: string,
    sessionId: string,
    organizationId: string,
    userId: string
  ): Promise<EnrichedMessage> {
    const startTime = performance.now();

    try {
      // Get or create session graph
      const graph = await this.getOrCreateSessionGraph(sessionId, organizationId);

      // Parallel enrichment operations
      const [entities, history, patterns, semanticContext] = await Promise.all([
        this.extractEntitiesFromMessage(message, graph.id, organizationId),
        this.getConversationHistory(sessionId, graph.id, organizationId),
        this.findRelevantPatterns(message, graph.id, organizationId),
        this.getSemanticContext(message, graph.id, organizationId)
      ]);

      // Determine topic and confidence
      const topic = this.determineTopic(history, entities);
      const confidence = this.calculateConfidence(patterns, semanticContext);

      log.info("Message enriched with knowledge graph", {
        sessionId,
        enrichmentTime: performance.now() - startTime,
        entitiesFound: entities.size,
        historyLength: history.length,
        patternsMatched: patterns.length,
        confidence
      });

      return {
        text: message,
        sessionId,
        organizationId,
        userId,
        entities,
        relationships: semanticContext.relationships || [],
        patterns,
        embeddings: semanticContext.embeddings,
        conversationHistory: history,
        topic,
        confidence
      };
    } catch (error) {
      // If knowledge graph is unavailable, return minimal enrichment
      log.warn("Knowledge graph enrichment failed, using fallback", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });

      return {
        text: message,
        sessionId,
        organizationId,
        userId,
        entities: new Map(),
        relationships: [],
        patterns: [],
        conversationHistory: [],
        topic: "general",
        confidence: 0.5
      };
    }
  }

  /**
   * Persist interaction to knowledge graph for future context
   * This runs async after response generation to not block streaming
   */
  async persistInteraction(
    enrichedMessage: EnrichedMessage,
    response: string,
    metadata: any
  ): Promise<void> {
    try {
      const graph = await this.getSessionGraph(
        enrichedMessage.sessionId,
        enrichedMessage.organizationId
      );

      if (!graph) {
        log.warn("Session graph not found for persistence", {
          sessionId: enrichedMessage.sessionId
        });
        return;
      }

      // Create conversation turn entities
      const userTurn = await this.createConversationTurn(
        graph.id,
        enrichedMessage.organizationId,
        enrichedMessage.sessionId,
        "user",
        enrichedMessage.text,
        metadata.userMetadata
      );

      const assistantTurn = await this.createConversationTurn(
        graph.id,
        enrichedMessage.organizationId,
        enrichedMessage.sessionId,
        "assistant",
        response,
        metadata.assistantMetadata
      );

      // Create relationship between turns
      if (userTurn && assistantTurn) {
        await knowledgeGraph.createRelationship({
          organizationId: enrichedMessage.organizationId,
          graphId: graph.id,
          source: userTurn.id,
          target: assistantTurn.id,
          type: "FOLLOWS",
          properties: {
            timestamp: new Date().toISOString(),
            confidence: enrichedMessage.confidence
          }
        });
      }

      // Store extracted entities and their relationships
      for (const [name, entity] of enrichedMessage.entities) {
        await this.storeEntity(graph.id, enrichedMessage.organizationId, entity);
      }

      log.debug("Interaction persisted to knowledge graph", {
        sessionId: enrichedMessage.sessionId,
        userTurnId: userTurn?.id,
        assistantTurnId: assistantTurn?.id,
        entitiesStored: enrichedMessage.entities.size
      });
    } catch (error) {
      // Don't fail the main flow if persistence fails
      log.error("Failed to persist interaction", {
        sessionId: enrichedMessage.sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Stream-compatible context injection
   * Injects context into the stream without disrupting flow
   */
  async* injectContextIntoStream(
    originalStream: AsyncGenerator<StreamPacket>,
    enrichedMessage: EnrichedMessage
  ): AsyncGenerator<StreamPacket> {
    // First, yield a context packet
    yield {
      id: `ctx-${Date.now()}`,
      sessionId: enrichedMessage.sessionId,
      level: StreamLevel.STATE,
      type: "data" as any,
      data: {
        context: {
          topic: enrichedMessage.topic,
          confidence: enrichedMessage.confidence,
          entityCount: enrichedMessage.entities.size,
          historyLength: enrichedMessage.conversationHistory.length,
          patternsMatched: enrichedMessage.patterns.length
        }
      },
      metadata: {
        timestamp: new Date().toISOString(),
        sequence: 0,
        priority: 100,
        agent: "hybrid-controller"
      }
    };

    // Then pass through all original stream packets
    let sequence = 1;
    for await (const packet of originalStream) {
      // Enhance packet metadata with context if needed
      yield {
        ...packet,
        metadata: {
          ...packet.metadata,
          sequence: sequence++,
          // Add context data without modifying the strict type
          agent: packet.metadata.agent || "hybrid-controller"
        }
      };
    }
  }

  // Private helper methods

  private async getOrCreateSessionGraph(
    sessionId: string,
    organizationId: string
  ): Promise<GraphResponseDto> {
    // Check cache first
    const cacheKey = `${organizationId}:${sessionId}`;
    if (this.graphCache.has(cacheKey)) {
      return this.graphCache.get(cacheKey)!;
    }

    try {
      // Try to get existing graph
      const graphs = await knowledgeGraph.listGraphs({
        organizationId,
        sessionId
      });

      if (graphs.data && graphs.data.length > 0) {
        const graph = graphs.data[0];
        this.graphCache.set(cacheKey, graph);
        return graph;
      }

      // Create new graph for session
      const newGraph = await knowledgeGraph.createGraph({
        organizationId,
        sessionId,
        metadata: {
          type: "conversation",
          createdAt: new Date().toISOString()
        }
      });

      if (newGraph.data) {
        this.graphCache.set(cacheKey, newGraph.data);
        return newGraph.data;
      }

      throw new Error("Failed to create session graph");
    } catch (error) {
      log.error("Failed to get or create session graph", {
        sessionId,
        organizationId,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  private async getSessionGraph(
    sessionId: string,
    organizationId: string
  ): Promise<GraphResponseDto | null> {
    const cacheKey = `${organizationId}:${sessionId}`;
    if (this.graphCache.has(cacheKey)) {
      return this.graphCache.get(cacheKey)!;
    }

    try {
      const graphs = await knowledgeGraph.listGraphs({
        organizationId,
        sessionId
      });

      if (graphs.data && graphs.data.length > 0) {
        const graph = graphs.data[0];
        this.graphCache.set(cacheKey, graph);
        return graph;
      }

      return null;
    } catch (error) {
      log.error("Failed to get session graph", {
        sessionId,
        organizationId,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  private async extractEntitiesFromMessage(
    message: string,
    graphId: string,
    organizationId: string
  ): Promise<Map<string, any>> {
    // This would integrate with NER or use the knowledge graph's entity extraction
    // For now, return a simple implementation
    const entities = new Map();

    // Extract potential entities (simplified)
    const words = message.split(/\s+/);
    for (const word of words) {
      if (word.length > 3 && word[0] === word[0].toUpperCase()) {
        entities.set(word, {
          text: word,
          type: "UNKNOWN",
          confidence: 0.5
        });
      }
    }

    return entities;
  }

  private async getConversationHistory(
    sessionId: string,
    graphId: string,
    organizationId: string
  ): Promise<ConversationTurn[]> {
    try {
      const entities = await knowledgeGraph.searchEntities({
        organizationId,
        graphId,
        query: sessionId,
        filters: [
          {
            field: "type",
            operator: "eq",
            value: "CONVERSATION_TURN"
          }
        ],
        limit: 20
      });

      if (!entities.data) {
        return [];
      }

      return entities.data.map(entity => ({
        id: entity.id,
        sessionId,
        role: entity.properties.role as "user" | "assistant",
        content: entity.properties.content as string,
        timestamp: entity.properties.timestamp as string,
        metadata: entity.properties.metadata as any
      }));
    } catch (error) {
      log.warn("Failed to get conversation history", {
        sessionId,
        error: error instanceof Error ? error.message : String(error)
      });
      return [];
    }
  }

  private async findRelevantPatterns(
    message: string,
    graphId: string,
    organizationId: string
  ): Promise<any[]> {
    try {
      const patterns = await knowledgeGraph.detectPatterns({
        organizationId,
        graphId,
        patternType: "behavioral"
      });

      return patterns.data || [];
    } catch (error) {
      log.warn("Failed to find patterns", {
        graphId,
        error: error instanceof Error ? error.message : String(error)
      });
      return [];
    }
  }

  private async getSemanticContext(
    message: string,
    graphId: string,
    organizationId: string
  ): Promise<any> {
    try {
      const searchResult = await knowledgeGraph.semanticSearch({
        organizationId,
        graphId,
        query: message,
        options: {
          k: 5,
          threshold: 0.7,
          includeRelationships: true
        }
      });

      return searchResult.data || { relationships: [], embeddings: undefined };
    } catch (error) {
      log.warn("Failed to get semantic context", {
        graphId,
        error: error instanceof Error ? error.message : String(error)
      });
      return { relationships: [], embeddings: undefined };
    }
  }

  private determineTopic(history: ConversationTurn[], entities: Map<string, any>): string {
    // Simple topic determination based on recent history and entities
    if (history.length > 0) {
      const recentTurn = history[history.length - 1];
      if (recentTurn.metadata?.intent) {
        return recentTurn.metadata.intent;
      }
    }

    // Check for workflow-related entities
    for (const [_, entity] of entities as Map<string, any>) {
      if (entity.type === "WORKFLOW" || entity.type === "PROCESS") {
        return "workflow_management";
      }
    }

    return "general";
  }

  private calculateConfidence(patterns: any[], semanticContext: any): number {
    let confidence = 0.5; // Base confidence

    // Boost confidence based on pattern matches
    if (patterns.length > 0) {
      confidence += 0.2 * Math.min(patterns.length / 3, 1);
    }

    // Boost confidence based on semantic matches
    if (semanticContext.relationships && semanticContext.relationships.length > 0) {
      confidence += 0.3 * Math.min(semanticContext.relationships.length / 5, 1);
    }

    return Math.min(confidence, 1.0);
  }

  private async createConversationTurn(
    graphId: string,
    organizationId: string,
    sessionId: string,
    role: "user" | "assistant",
    content: string,
    metadata?: any
  ): Promise<any> {
    try {
      const entity = await knowledgeGraph.createEntity({
        organizationId,
        graphId,
        type: "CUSTOM", // Using CUSTOM as CONVERSATION_TURN is not in the defined types
        properties: {
          type: "CONVERSATION_TURN",
          sessionId,
          role,
          content,
          timestamp: new Date().toISOString(),
          metadata: metadata || {}
        }
      });

      return entity.data;
    } catch (error) {
      log.error("Failed to create conversation turn", {
        sessionId,
        role,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  private async storeEntity(
    graphId: string,
    organizationId: string,
    entity: any
  ): Promise<void> {
    try {
      await knowledgeGraph.createEntity({
        organizationId,
        graphId,
        type: entity.type || "CUSTOM",
        properties: entity
      });
    } catch (error) {
      log.warn("Failed to store entity", {
        entity,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
}

// Export singleton instance
export const hybridController = new HybridController();
