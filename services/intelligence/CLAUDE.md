# Intelligence Service - Meta-Agent Architecture

## Overview

The Intelligence Service implements a sophisticated multi-agent system using LangGraph for orchestrating AI-powered workflow generation, refinement, and validation. This service serves as the brain of the platform, processing natural language requests and generating Serverless Workflow 1.0.0 specifications.

## Architecture Components

### Core System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Conversation Graph                       │
│                  (LangGraph StateGraph)                     │
│  ┌─────────┐                                                │
│  │  START  │──────────────────────────┐                     │
│  └─────────┘                          ▼                     │
│                              ┌──────────────────┐           │
│                              │   Supervisor     │           │
│                              │     Agent        │           │
│                              └────────┬─────────┘           │
│                                       │                     │
│              ┌────────────────────────┼────────────────┐    │
│              ▼                        ▼                ▼    │
│      ┌──────────────┐       ┌──────────────┐  ┌───────────┐ │
│      │Intent Agent  │       │Workflow Agent│  │Refinement │ │
│      └──────────────┘       └──────────────┘  │   Agent   │ │
│                                               └───────────┘ │
│                                       │                     │
│                              ┌────────┴─────────┐           │
│                              │                  ▼           │
│                              │         ┌──────────────┐     │
│                              │         │ Validation   │     │
│                              │         │    Agent     │     │
│                              │         └──────────────┘     │
│                              ▼                              │
│                          ┌─────────┐                        │
│                          │   END   │                        │
│                          └─────────┘                        │
└─────────────────────────────────────────────────────────────┘
```

### Key Files and Their Responsibilities

#### Core Orchestration

- **`backend/core/conversation-graph.ts`**: Main LangGraph workflow orchestrator
  - Manages conversation state and flow
  - Handles streaming response generation
  - Coordinates workflow generation and refinement
- **`backend/core/state/enhanced-state.ts`**: Comprehensive state management
  - Uses LangGraph's `Annotation.Root` pattern
  - Type-safe state composition with automatic merging
  - Tracks session, understanding, workflow, coordination, RAG, streaming, errors, and metrics

#### Specialized Agents

- **`backend/core/agents/supervisor-agent.ts`**: Orchestration and routing

  - Routes tasks to appropriate specialized agents
  - Assesses progress and determines next steps
  - Manages agent coordination and parallel execution

- **`backend/core/agents/intent-agent.ts`**: Natural language understanding

  - Classifies user intent with confidence scoring
  - Extracts entities and requirements
  - Builds contextual understanding from conversation history

- **`backend/core/agents/workflow-agent.ts`**: Workflow generation

  - Generates Serverless Workflow 1.0.0 specifications
  - Matches patterns from knowledge base
  - Supports progressive chunk generation for streaming

- **`backend/core/agents/refinement-agent.ts`**: Workflow refinement

  - **CRITICAL**: Preserves existing workflow elements unless explicitly told to remove
  - Analyzes refinement requirements and applies targeted changes
  - Tracks version changes and impact assessment

- **`backend/core/agents/validation-agent.ts`**: Specification validation
  - Multi-category validation (syntax, semantics, security, performance)
  - Determines deployment readiness
  - Provides actionable recommendations for fixes

#### Streaming and Real-time Processing

- **`backend/core/streaming-workflow-generator.ts`**: Progressive workflow generation
  - Generates workflows in phases: metadata → skeleton → states → functions → validation
  - Supports real-time chunk streaming with progress tracking
  - Includes intelligent fallback mechanisms for LLM failures

#### API and Integration

- **`backend/routes/process.routes.ts`**: REST API endpoints

  - `/intelligence/process`: Synchronous processing
  - `/intelligence/process/stream`: Server-sent events streaming

- **`backend/routes/websocket.routes.ts`**: WebSocket support
  - `/intelligence/websocket/stream`: Browser-compatible WebSocket streaming
  - Supports API key authentication via query parameters

## Key Patterns and Best Practices

### 1. Workflow Preservation Pattern (CRITICAL)

When refining workflows, the system MUST preserve existing elements unless explicitly told to remove them:

```typescript
// Example from refinement-agent.ts
// ALWAYS preserve existing states, functions, events unless user explicitly says "remove"
const allExistingElements = [
  ...existingStates.map((s) => `state:${s}`),
  ...existingFunctions.map((f) => `function:${f}`),
  ...existingEvents.map((e) => `event:${e}`),
];

for (const element of allExistingElements) {
  const isBeingRemoved = analysis.operations.some(
    (op) =>
      op.type === "remove" &&
      op.target.toLowerCase().includes(name.toLowerCase()),
  );

  if (!isBeingRemoved && !analysis.preservedFeatures.includes(element)) {
    analysis.preservedFeatures.push(element);
  }
}
```

### 2. State Management Pattern

Uses LangGraph's Annotation.Root for type-safe state composition:

```typescript
export const EnhancedStateAnnotation = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (curr, next) => [...curr, ...next],
    default: () => [],
  }),
  workflow: Annotation<WorkflowManagement>({
    reducer: (curr, next) => ({
      ...curr,
      ...next,
      drafts: next?.drafts || curr?.drafts || [],
    }),
  }),
  // ... other state fields
});
```

### 3. Streaming Architecture

The system supports multiple levels of streaming:

- **Token-level**: Direct streaming from LLM
- **Chunk-level**: Progressive workflow component generation
- **State-level**: State machine transitions

### 4. Error Recovery Pattern

Implements circuit breaker pattern for resilience:

```typescript
circuitBreaker: {
  state: "closed" | "open" | "half-open",
  failures: number,
  lastFailureTime?: string,
  nextRetryTime?: string,
}
```

## Development Guidelines

### Adding New Agents

1. Create agent class in `backend/core/agents/`
2. Implement processing method with state updates
3. Create traceable node wrapper for LangGraph integration
4. Register in supervisor routing logic
5. Update state types if needed

### Modifying Workflow Generation

1. **CRITICAL**: Always preserve existing workflow elements unless explicitly removing
2. Use progressive generation pattern for streaming support
3. Validate specifications against Serverless Workflow 1.0.0 standard
4. Track changes for version history

### Testing Considerations

- Test agent isolation and coordination
- Verify workflow preservation during refinement
- Validate streaming chunk generation
- Ensure error recovery mechanisms work

## Configuration

### LLM Configuration

The service supports multiple LLM providers:

- **Azure OpenAI** (preferred for streaming)
- **OpenAI**
- **Anthropic Claude**

Configuration is handled via environment variables:

```bash
# Azure OpenAI
OPENAI_API_KEY=your-key
OPENAI_API_TYPE=azure
OPENAI_ENDPOINT=https://your-instance.openai.azure.com/
OPENAI_DEPLOYMENT_NAME=your-deployment
OPENAI_API_VERSION=2024-02-15-preview

# Standard OpenAI
OPENAI_API_KEY=your-key

# Anthropic
ANTHROPIC_API_KEY=your-key
```

### Feature Flags

- **Hybrid Mode**: Enable enhanced intelligence with knowledge graph
- **Streaming**: Enable/disable streaming responses
- **Deployment Agent**: Currently disabled for preprod environment

## Common Issues and Solutions

### Issue: Workflow elements disappearing during refinement

**Solution**: Check preservation logic in refinement-agent.ts. Ensure `preservedFeatures` includes all existing elements unless explicitly marked for removal.

### Issue: Streaming chunks arriving out of order

**Solution**: Check the progressive generation phases. Ensure proper awaiting of promises and sequential chunk yielding.

### Issue: LLM returning malformed JSON

**Solution**: Fallback mechanisms in place. Check `streaming-workflow-generator.ts` for context-aware fallback generation.

## Monitoring and Debugging

### Key Metrics

- Agent latencies (per agent)
- Streaming throughput (tokens/chunks per second)
- Cache hit rates
- Error recovery attempts
- Circuit breaker state changes

### Debug Logging

Enable verbose logging with:

```typescript
log.info("Event description", {
  sessionId,
  agentName,
  phase,
  // Include relevant context
});
```

## API Usage Examples

### Synchronous Processing

```bash
curl -X POST http://localhost:4000/intelligence/process \
  -H "X-API-Key: your-api-key" \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "session-123",
    "organization_id": "organization-456",
    "user_id": "user-789",
    "message": "Create a workflow for processing insurance claims",
    "conversation_step": "initial"
  }'
```

### Streaming Processing

```javascript
const eventSource = new EventSource(
  `/intelligence/process/stream?api_key=${apiKey}`,
  {
    method: "POST",
    body: JSON.stringify(requestData),
  },
);

eventSource.onmessage = (event) => {
  const chunk = JSON.parse(event.data);
  // Handle progressive updates
};
```

## Future Enhancements

1. **RAG Integration**: Full retrieval-augmented generation with vector search
2. **Deployment Agent**: Re-enable for production environments
3. **Pattern Learning**: Implement adaptive pattern matching from successful workflows
4. **Multi-organization Isolation**: Enhanced organization-specific knowledge bases
5. **Workflow Versioning**: Full git-like versioning with branching/merging

## Important Notes

- **Deployment Agent Disabled**: Currently disabled for preprod. Workflows complete after validation.
- **Preservation by Default**: Always preserve existing workflow elements unless explicitly told to remove.
- **Streaming First**: The architecture is optimized for streaming responses.
- **State Safety**: All state mutations go through LangGraph reducers for consistency.
