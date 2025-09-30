# Hybrid Conversation System Usage Guide

## Overview

The Hybrid Conversation System enhances the intelligence service with conversational memory and context management via the Knowledge Graph MCP server, while preserving all existing SSE and multi-level streaming functionality.

## Key Features

- **Conversational Memory**: Persistent context across sessions using the knowledge graph
- **Pattern Learning**: Learns from successful interactions to improve future responses
- **Topic Tracking**: Maintains conversation topic awareness across turns
- **Zero-Disruption Integration**: Works alongside existing streaming without modifications
- **Graceful Degradation**: Continues functioning if knowledge graph is unavailable

## Architecture

```
User Request → Enhanced Intelligence Service
                    ↓
            [Parallel Processing]
                ↙          ↘
    Knowledge Graph        Base Intelligence
      Enrichment             Processing
         ↓                      ↓
    Context Data           Response Stream
         ↘                    ↙
          Enhanced Response Stream
                    ↓
                  Client
```

## Usage

### Basic Integration

To use the enhanced intelligence service with default configuration:

```typescript
import { getEnhancedIntelligenceService } from "./core/hybrid";

// Get enhanced service instance
const intelligenceService = getEnhancedIntelligenceService();

// Use exactly like the regular intelligence service
const response = await intelligenceService.processRequest({
  session_id: "session-123",
  organization_id: "organization-456",
  user_id: "user-789",
  message: "Create a workflow for claim processing",
  conversation_step: "initial",
  context: {},
});
```

### Streaming with Context

The enhanced service automatically injects context into streams:

```typescript
const stream = intelligenceService.streamRequest(request);

for await (const chunk of stream) {
  if (chunk.type === "context") {
    // Context enrichment packet
    console.log("Topic:", chunk.metadata?.topic);
    console.log("Confidence:", chunk.metadata?.confidence);
  } else if (chunk.type === "token") {
    // Regular streaming tokens
    process.stdout.write(chunk.content);
  }
}
```

### Configuration Options

```typescript
const intelligenceService = getEnhancedIntelligenceService({
  enableKnowledgeGraph: true, // Enable knowledge graph integration
  enablePatternLearning: true, // Learn from interactions
  enableTopicTracking: true, // Track conversation topics
  maxEnrichmentLatency: 100, // Max ms to wait for enrichment
});
```

### Environment Variables

Control features via environment variables:

```bash
# Enable/disable features
ENABLE_KNOWLEDGE_GRAPH=true
ENABLE_PATTERN_LEARNING=true
ENABLE_TOPIC_TRACKING=true
MAX_ENRICHMENT_LATENCY=100
```

## Integration Points

### 1. Minimal Change Integration

To add hybrid features to existing routes with minimal changes:

```typescript
// In your existing route file
import { getIntelligenceService } from "../services/intelligence.service";
import {
  isHybridEnabled,
  getEnhancedIntelligenceService,
} from "../core/hybrid";

// Conditionally use enhanced service
const intelligenceService = isHybridEnabled()
  ? getEnhancedIntelligenceService()
  : getIntelligenceService();

// Rest of your code remains unchanged
```

### 2. Direct Hybrid Controller Usage

For advanced use cases, use the hybrid controller directly:

```typescript
import { hybridController } from "../core/hybrid/hybrid-controller";

// Enrich a message
const enriched = await hybridController.enrichMessage(
  message,
  sessionId,
  organizationId,
  userId,
);

// Access enrichment data
console.log("Entities found:", enriched.entities);
console.log("Conversation history:", enriched.conversationHistory);
console.log("Patterns matched:", enriched.patterns);
console.log("Topic:", enriched.topic);
console.log("Confidence:", enriched.confidence);
```

### 3. Custom Stream Enhancement

Enhance any existing stream with context:

```typescript
import { streamingIntegration } from "../core/hybrid/streaming-integration";

// Enhance an existing stream
const enhancedStream = streamingIntegration.enhanceStream(
  originalStream,
  request,
);

// Use the enhanced stream
for await (const chunk of enhancedStream) {
  // Process enhanced chunks
}
```

## How It Works

### Context Enrichment Process

1. **Parallel Processing**: When a request arrives, enrichment runs in parallel with base processing
2. **Timeout Protection**: Enrichment has a maximum latency (default 100ms) to prevent delays
3. **Graceful Fallback**: If enrichment fails or times out, processing continues normally
4. **Async Persistence**: Context is persisted to the knowledge graph after response generation

### Knowledge Graph Integration

The system uses the knowledge graph to:

1. **Store Conversation Turns**: Each user/assistant interaction is stored as entities
2. **Track Relationships**: Links between turns, entities, and patterns
3. **Semantic Search**: Find relevant context from previous interactions
4. **Pattern Detection**: Identify recurring patterns in conversations

### Streaming Preservation

The hybrid system preserves SSE streaming by:

1. **Non-blocking Enrichment**: Context enrichment never blocks the stream
2. **Optional Context Packets**: Context is injected as optional metadata packets
3. **Format Preservation**: Original chunk format remains unchanged
4. **Backward Compatibility**: Works with clients that ignore context packets

## Performance Characteristics

- **First Token Latency**: < 30ms additional overhead (enrichment runs in parallel)
- **Context Enrichment**: 50-100ms typical (configurable timeout)
- **Memory Usage**: ~10MB per active session
- **Persistence**: Async, non-blocking (~50ms typical)

## Error Handling

The system handles errors gracefully:

- **Knowledge Graph Unavailable**: Falls back to base intelligence service
- **Enrichment Timeout**: Continues with unenriched response
- **Persistence Failure**: Logs error but doesn't affect response
- **Pattern Learning Failure**: Continues without learning

## Testing

Run the hybrid integration tests:

```bash
pnpm test hybrid-integration.test.ts
```

## Migration Path

### Phase 1: Shadow Mode

- Deploy with `ENABLE_KNOWLEDGE_GRAPH=true`
- Monitor enrichment latency and success rate
- Collect patterns and context without using them

### Phase 2: Context Injection

- Enable context packets in streams
- Monitor client compatibility
- Measure improvement in response quality

### Phase 3: Pattern Learning

- Enable `ENABLE_PATTERN_LEARNING=true`
- Monitor pattern match rates
- Tune confidence thresholds

### Phase 4: Full Integration

- Enable all features
- Remove fallback to base service
- Optimize enrichment latency

## Troubleshooting

### High Enrichment Latency

- Check knowledge graph service health
- Reduce `MAX_ENRICHMENT_LATENCY` to fail faster
- Check network latency to knowledge graph

### Missing Context

- Verify knowledge graph is running
- Check session graph creation
- Verify organization/session IDs are correct

### Stream Disruption

- Ensure client handles context packets
- Check for errors in enrichment
- Verify timeout configuration

## Best Practices

1. **Always Set Timeouts**: Configure `maxEnrichmentLatency` based on your SLA
2. **Monitor Enrichment Rate**: Track how often enrichment succeeds
3. **Cache Sessions**: The hybrid controller caches session graphs
4. **Batch Persistence**: Persistence happens async after streaming
5. **Feature Flags**: Use environment variables for gradual rollout
