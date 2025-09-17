# Greenfield Hybrid Conversational System Implementation

## Architecture Overview

A pure greenfield implementation of a hybrid conversational system that natively combines graph orchestration with conversational patterns and persistent knowledge management.

```mermaid
graph TB
    subgraph "Entry Layer"
        API[Stream API Gateway]
        WS[WebSocket Handler]
        SSE[SSE Stream Manager]
    end
    
    subgraph "Hybrid Core"
        HC[Hybrid Controller]
        DI[Dialogue Intelligence]
        GO[Graph Orchestrator]
        KI[Knowledge Interface]
    end
    
    subgraph "Execution Engines"
        SE[Simple Flow Engine]
        CE[Complex Graph Engine]
        PE[Pattern Matcher]
    end
    
    subgraph "Knowledge Persistence"
        PG[PostgreSQL JSONB]
        VE[Vector Embeddings]
        GP[Graph Patterns]
    end
    
    subgraph "Intelligence Layer"
        NLU[NLU Processor]
        IG[Intent Gateway]
        CG[Context Generator]
    end
    
    API --> HC
    WS --> HC
    SSE --> HC
    HC --> DI & GO & KI
    DI --> SE
    GO --> CE
    KI --> PE
    All --> PG & VE & GP
    NLU --> IG --> CG
```

## Core Design Principles

### 1. Native Hybrid Architecture
- No legacy adapters or compatibility layers
- Unified state model from the start
- Single source of truth for all conversation data
- Stream-first design with backpressure handling

### 2. Knowledge-First Design
```typescript
interface ConversationKnowledge {
  entities: Map<string, Entity>;
  relationships: Graph<EntityRelationship>;
  patterns: PatternLibrary;
  embeddings: VectorSpace;
  history: TemporalGraph;
}
```

### 3. Intelligent Routing
```typescript
type RouteDecision = 
  | { type: 'simple'; handler: SimpleFlowHandler }
  | { type: 'complex'; graph: GraphDefinition }
  | { type: 'pattern'; template: PatternTemplate }
  | { type: 'clarification'; dialogue: DialogueTree };
```

## Implementation Phases

### Phase 1: Core Infrastructure (Week 1)

#### 1.1 Database Schema
```sql
-- Main conversation storage
CREATE TABLE conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL,
    state JSONB NOT NULL DEFAULT '{}',
    knowledge_graph JSONB NOT NULL DEFAULT '{"entities":[],"relationships":[]}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pattern library
CREATE TABLE patterns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pattern_type VARCHAR(50) NOT NULL,
    template JSONB NOT NULL,
    success_rate FLOAT DEFAULT 0.0,
    usage_count INTEGER DEFAULT 0,
    embeddings vector(1536),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User preferences and learned behaviors
CREATE TABLE user_knowledge (
    user_id UUID PRIMARY KEY,
    preferences JSONB NOT NULL DEFAULT '{}',
    learned_patterns JSONB[] DEFAULT ARRAY[]::JSONB[],
    interaction_stats JSONB DEFAULT '{}',
    embeddings vector(1536),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_conversations_session ON conversations(session_id);
CREATE INDEX idx_patterns_embeddings ON patterns USING ivfflat (embeddings vector_cosine_ops);
CREATE INDEX idx_user_embeddings ON user_knowledge USING ivfflat (embeddings vector_cosine_ops);
CREATE INDEX idx_knowledge_graph ON conversations USING gin (knowledge_graph);
```

#### 1.2 Core Types
```typescript
// Pure functional state management
interface HybridState {
  readonly conversation: ConversationState;
  readonly knowledge: KnowledgeGraph;
  readonly routing: RoutingContext;
  readonly stream: StreamContext;
}

interface ConversationState {
  readonly turns: ConversationTurn[];
  readonly currentTopic: Topic;
  readonly goals: Goal[];
  readonly clarifications: ClarificationQueue;
  readonly confidence: number;
}

interface KnowledgeGraph {
  readonly entities: ReadonlyMap<EntityId, Entity>;
  readonly relationships: ReadonlySet<Relationship>;
  readonly patterns: ReadonlyArray<Pattern>;
  readonly embeddings: EmbeddingSpace;
}
```

### Phase 2: Hybrid Controller (Week 2)

#### 2.1 Main Controller
```typescript
export class HybridController {
  private readonly router: IntelligentRouter;
  private readonly knowledge: KnowledgeManager;
  private readonly stream: StreamManager;
  
  async processMessage(
    message: UserMessage,
    context: SessionContext
  ): AsyncGenerator<StreamChunk> {
    // Enrich message with knowledge
    const enriched = await this.knowledge.enrich(message, context);
    
    // Determine routing strategy
    const route = await this.router.analyze(enriched);
    
    // Execute with streaming
    yield* this.executeRoute(route, enriched);
    
    // Update knowledge graph
    await this.knowledge.persist(enriched, route.result);
  }
  
  private async* executeRoute(
    route: RouteDecision,
    message: EnrichedMessage
  ): AsyncGenerator<StreamChunk> {
    switch (route.type) {
      case 'simple':
        yield* this.executeSimpleFlow(route.handler, message);
        break;
      case 'complex':
        yield* this.executeGraphFlow(route.graph, message);
        break;
      case 'pattern':
        yield* this.executePattern(route.template, message);
        break;
      case 'clarification':
        yield* this.executeClarification(route.dialogue, message);
        break;
    }
  }
}
```

#### 2.2 Intelligent Router
```typescript
export class IntelligentRouter {
  async analyze(message: EnrichedMessage): Promise<RouteDecision> {
    const features = await this.extractFeatures(message);
    
    // Check for known patterns first
    const pattern = await this.patternMatcher.match(features);
    if (pattern && pattern.confidence > 0.8) {
      return { type: 'pattern', template: pattern.template };
    }
    
    // Analyze complexity
    const complexity = this.computeComplexity(features);
    
    // Check for ambiguity
    if (features.ambiguity > 0.5) {
      return { 
        type: 'clarification', 
        dialogue: this.buildClarificationTree(features)
      };
    }
    
    // Route based on complexity
    if (complexity < 0.3) {
      return { 
        type: 'simple', 
        handler: this.selectSimpleHandler(features)
      };
    }
    
    // Complex multi-step flow
    return {
      type: 'complex',
      graph: this.buildGraph(features)
    };
  }
}
```

### Phase 3: Knowledge Graph MCP Server (Week 3)

#### 3.1 MCP Server Implementation
```typescript
export class KnowledgeGraphMCPServer {
  private readonly db: PostgreSQLClient;
  private readonly vectorStore: PGVector;
  
  // Core MCP tools
  tools = {
    // Entity management
    createEntity: this.createEntity.bind(this),
    updateEntity: this.updateEntity.bind(this),
    deleteEntity: this.deleteEntity.bind(this),
    findEntities: this.findEntities.bind(this),
    
    // Relationship management
    createRelationship: this.createRelationship.bind(this),
    removeRelationship: this.removeRelationship.bind(this),
    traverseGraph: this.traverseGraph.bind(this),
    
    // Pattern operations
    storePattern: this.storePattern.bind(this),
    matchPattern: this.matchPattern.bind(this),
    updatePatternSuccess: this.updatePatternSuccess.bind(this),
    
    // Semantic search
    semanticSearch: this.semanticSearch.bind(this),
    findSimilar: this.findSimilar.bind(this),
    
    // User knowledge
    updatePreferences: this.updatePreferences.bind(this),
    getLearnedPatterns: this.getLearnedPatterns.bind(this),
  };
  
  async createEntity(params: CreateEntityParams): Promise<Entity> {
    const embedding = await this.generateEmbedding(params.content);
    
    const entity = await this.db.transaction(async (tx) => {
      // Store in JSONB
      const result = await tx.query(`
        UPDATE conversations 
        SET knowledge_graph = jsonb_set(
          knowledge_graph,
          '{entities}',
          knowledge_graph->'entities' || $1::jsonb
        )
        WHERE session_id = $2
        RETURNING knowledge_graph->'entities'->-1 as entity
      `, [JSON.stringify(params), params.sessionId]);
      
      // Store embedding
      await this.vectorStore.insert({
        id: result.entity.id,
        vector: embedding,
        metadata: params
      });
      
      return result.entity;
    });
    
    return entity;
  }
  
  async semanticSearch(params: SemanticSearchParams): Promise<SearchResult[]> {
    const queryEmbedding = await this.generateEmbedding(params.query);
    
    const results = await this.vectorStore.search({
      vector: queryEmbedding,
      topK: params.limit || 10,
      filter: params.filter
    });
    
    return results.map(r => ({
      entity: r.metadata,
      similarity: r.score,
      relationships: this.getRelationships(r.id)
    }));
  }
}
```

### Phase 4: Execution Engines (Week 4)

#### 4.1 Simple Flow Engine
```typescript
export class SimpleFlowEngine {
  async* execute(
    handler: SimpleFlowHandler,
    message: EnrichedMessage
  ): AsyncGenerator<StreamChunk> {
    // Direct response generation
    const response = await handler.process(message);
    
    // Stream tokens
    for await (const token of this.tokenizer.stream(response)) {
      yield {
        type: 'token',
        content: token,
        metadata: { engine: 'simple' }
      };
    }
    
    // Final metadata
    yield {
      type: 'metadata',
      content: null,
      metadata: {
        engine: 'simple',
        latency: performance.now() - startTime,
        tokens: response.length
      }
    };
  }
}
```

#### 4.2 Complex Graph Engine
```typescript
export class ComplexGraphEngine {
  private readonly graph: StateGraph<HybridState>;
  
  async* execute(
    graphDef: GraphDefinition,
    message: EnrichedMessage
  ): AsyncGenerator<StreamChunk> {
    // Build graph dynamically
    const graph = this.buildGraph(graphDef);
    
    // Create initial state
    const initialState: HybridState = {
      conversation: this.initConversation(message),
      knowledge: await this.loadKnowledge(message.sessionId),
      routing: graphDef.routing,
      stream: { buffer: [], position: 0 }
    };
    
    // Execute with streaming
    const stream = await graph.streamEvents(initialState, {
      version: "v2",
      streamMode: "messages"
    });
    
    for await (const event of stream) {
      if (event.event === "on_chain_stream") {
        yield {
          type: 'token',
          content: event.data.chunk,
          metadata: {
            engine: 'complex',
            node: event.name,
            step: event.metadata?.step
          }
        };
      }
    }
  }
  
  private buildGraph(definition: GraphDefinition): StateGraph<HybridState> {
    const graph = new StateGraph<HybridState>({
      channels: hybridStateChannels
    });
    
    // Add nodes dynamically based on definition
    for (const node of definition.nodes) {
      graph.addNode(node.id, this.createNodeHandler(node));
    }
    
    // Add edges
    for (const edge of definition.edges) {
      if (edge.condition) {
        graph.addConditionalEdges(
          edge.from,
          this.createCondition(edge.condition),
          edge.toMap
        );
      } else {
        graph.addEdge(edge.from, edge.to);
      }
    }
    
    return graph.compile();
  }
}
```

### Phase 5: Pattern Learning System (Week 5)

#### 5.1 Pattern Matcher
```typescript
export class PatternMatcher {
  private readonly patterns: PatternLibrary;
  private readonly threshold = 0.75;
  
  async match(features: MessageFeatures): Promise<Pattern | null> {
    // Get candidate patterns
    const candidates = await this.getCandidates(features);
    
    // Score each pattern
    const scored = await Promise.all(
      candidates.map(async (pattern) => ({
        pattern,
        score: await this.scorePattern(pattern, features)
      }))
    );
    
    // Select best match above threshold
    const best = scored.reduce((max, curr) => 
      curr.score > max.score ? curr : max
    );
    
    if (best.score > this.threshold) {
      // Update usage statistics
      await this.updateUsageStats(best.pattern);
      return best.pattern;
    }
    
    return null;
  }
  
  async learn(
    interaction: CompletedInteraction
  ): Promise<void> {
    // Extract pattern from successful interaction
    const pattern = this.extractPattern(interaction);
    
    // Check if similar pattern exists
    const similar = await this.findSimilar(pattern);
    
    if (similar && similar.similarity > 0.9) {
      // Merge with existing pattern
      await this.mergePatterns(similar.pattern, pattern);
    } else {
      // Store new pattern
      await this.storePattern(pattern);
    }
  }
}
```

## API Design

### Stream-Native REST API
```typescript
// POST /api/conversation/stream
export async function* streamConversation(
  req: StreamRequest
): AsyncGenerator<StreamResponse> {
  const controller = new HybridController();
  
  for await (const chunk of controller.processMessage(
    req.message,
    req.context
  )) {
    yield {
      id: generateEventId(),
      type: chunk.type,
      data: chunk.content,
      metadata: chunk.metadata,
      timestamp: Date.now()
    };
  }
}
```

### WebSocket Protocol
```typescript
interface WSMessage {
  type: 'message' | 'control' | 'knowledge';
  payload: any;
  metadata: {
    sessionId: string;
    timestamp: number;
    sequence: number;
  };
}
```

## Performance Targets

### Latency Goals
- Simple queries: < 30ms first token
- Complex flows: < 100ms first token
- Pattern matching: < 20ms
- Knowledge retrieval: < 50ms
- Semantic search: < 100ms for 10K entities

### Throughput
- 1000+ concurrent sessions
- 10K+ messages/second
- Sub-second pattern learning
- Real-time knowledge updates

### Resource Efficiency
- < 100MB memory per session
- < 5% CPU for idle sessions
- Automatic session cleanup
- Connection pooling for DB

## Testing Strategy

### Unit Tests
```typescript
describe('HybridController', () => {
  it('routes simple queries to simple engine', async () => {
    const controller = new HybridController();
    const result = await controller.processMessage(
      { text: "What's the weather?" },
      mockContext
    );
    expect(result.engine).toBe('simple');
  });
  
  it('handles ambiguous queries with clarification', async () => {
    const controller = new HybridController();
    const result = await controller.processMessage(
      { text: "Set it up" },
      mockContext
    );
    expect(result.type).toBe('clarification');
  });
});
```

### Integration Tests
- End-to-end conversation flows
- Knowledge persistence verification
- Pattern learning validation
- Stream integrity checks

### Load Tests
- Simulate 1000 concurrent users
- Measure latency under load
- Test pattern library scaling
- Verify knowledge graph performance

## Migration Strategy

Since this is greenfield:

1. **Start Fresh**: No migration needed
2. **Build Core**: Implement hybrid controller first
3. **Add Intelligence**: Layer in NLU and pattern matching
4. **Enable Persistence**: Deploy knowledge graph
5. **Optimize**: Profile and tune performance

## Monitoring & Observability

### Key Metrics
```typescript
interface ConversationMetrics {
  latency: HistogramMetric;
  routingDecisions: CounterMetric;
  patternMatches: CounterMetric;
  knowledgeOperations: CounterMetric;
  streamBytes: GaugeMetric;
  activeSession: GaugeMetric;
}
```

### Tracing
- OpenTelemetry integration
- Distributed tracing across engines
- Knowledge graph query tracing
- Pattern matching profiling

## Security & Privacy

### Data Protection
- Encryption at rest for knowledge graphs
- Session isolation in multi-tenant setup
- PII detection and masking
- Audit logging for knowledge access

### Rate Limiting
```typescript
const rateLimits = {
  messages: '100/minute',
  knowledgeQueries: '1000/minute',
  patternLearning: '10/minute',
  semanticSearch: '50/minute'
};
```

## Conclusion

This greenfield implementation provides a clean, efficient hybrid conversational system without any legacy constraints. The architecture is optimized for:

1. **Performance**: Sub-50ms latency for simple queries
2. **Intelligence**: Pattern learning and semantic understanding
3. **Persistence**: Full knowledge graph with history
4. **Scalability**: Designed for 1000+ concurrent users
5. **Maintainability**: Clean architecture with clear boundaries