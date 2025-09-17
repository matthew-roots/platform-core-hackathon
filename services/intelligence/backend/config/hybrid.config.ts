/**
 * Hybrid System Configuration
 * 
 * Controls the hybrid conversation system features and integration
 */

// Feature flags from environment
export const HYBRID_CONFIG = {
  // Master switch for hybrid features
  ENABLED: process.env.ENABLE_HYBRID_FEATURES !== "false",
  
  // Individual feature controls
  KNOWLEDGE_GRAPH: process.env.ENABLE_KNOWLEDGE_GRAPH !== "false",
  PATTERN_LEARNING: process.env.ENABLE_PATTERN_LEARNING !== "false",
  TOPIC_TRACKING: process.env.ENABLE_TOPIC_TRACKING !== "false",
  
  // Performance tuning
  MAX_ENRICHMENT_LATENCY: parseInt(process.env.MAX_ENRICHMENT_LATENCY || "100"),
  ENRICHMENT_TIMEOUT: parseInt(process.env.ENRICHMENT_TIMEOUT || "100"),
  PERSIST_ASYNC: process.env.PERSIST_ASYNC !== "false",
  STREAM_CONTEXT_PACKETS: process.env.STREAM_CONTEXT_PACKETS !== "false",
  
  // Logging
  LOG_ENRICHMENT: process.env.LOG_ENRICHMENT === "true",
  LOG_PATTERNS: process.env.LOG_PATTERNS === "true",
};

/**
 * Get configuration for the enhanced intelligence service
 */
export function getEnhancedServiceConfig() {
  return {
    enableKnowledgeGraph: HYBRID_CONFIG.KNOWLEDGE_GRAPH && HYBRID_CONFIG.ENABLED,
    enablePatternLearning: HYBRID_CONFIG.PATTERN_LEARNING && HYBRID_CONFIG.ENABLED,
    enableTopicTracking: HYBRID_CONFIG.TOPIC_TRACKING && HYBRID_CONFIG.ENABLED,
    maxEnrichmentLatency: HYBRID_CONFIG.MAX_ENRICHMENT_LATENCY,
  };
}

/**
 * Get configuration for streaming integration
 */
export function getStreamingConfig() {
  return {
    enableKnowledgeGraph: HYBRID_CONFIG.KNOWLEDGE_GRAPH && HYBRID_CONFIG.ENABLED,
    enrichmentTimeout: HYBRID_CONFIG.ENRICHMENT_TIMEOUT,
    persistAsync: HYBRID_CONFIG.PERSIST_ASYNC,
    streamContextPackets: HYBRID_CONFIG.STREAM_CONTEXT_PACKETS,
  };
}

/**
 * Check if hybrid features should be used
 */
export function shouldUseHybrid(): boolean {
  return HYBRID_CONFIG.ENABLED && HYBRID_CONFIG.KNOWLEDGE_GRAPH;
}