/**
 * Hybrid System Exports
 * 
 * Central export point for the hybrid conversation system components
 */

export * from "./hybrid-controller";
export * from "./streaming-integration";
export { getEnhancedIntelligenceService } from "../../services/enhanced-intelligence.service";
export type { EnhancedConfig } from "../../services/enhanced-intelligence.service";

// Feature flags for gradual rollout
export const HYBRID_FEATURES = {
  ENABLE_KNOWLEDGE_GRAPH: process.env.ENABLE_KNOWLEDGE_GRAPH !== "false",
  ENABLE_PATTERN_LEARNING: process.env.ENABLE_PATTERN_LEARNING !== "false",
  ENABLE_TOPIC_TRACKING: process.env.ENABLE_TOPIC_TRACKING !== "false",
  MAX_ENRICHMENT_LATENCY: parseInt(process.env.MAX_ENRICHMENT_LATENCY || "100"),
};

/**
 * Check if hybrid features are enabled
 */
export function isHybridEnabled(): boolean {
  return HYBRID_FEATURES.ENABLE_KNOWLEDGE_GRAPH;
}

/**
 * Get feature configuration
 */
export function getHybridConfig() {
  return {
    enableKnowledgeGraph: HYBRID_FEATURES.ENABLE_KNOWLEDGE_GRAPH,
    enablePatternLearning: HYBRID_FEATURES.ENABLE_PATTERN_LEARNING,
    enableTopicTracking: HYBRID_FEATURES.ENABLE_TOPIC_TRACKING,
    maxEnrichmentLatency: HYBRID_FEATURES.MAX_ENRICHMENT_LATENCY,
  };
}