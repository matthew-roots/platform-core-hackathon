# PROMPT 02_02: Replace LangGraph Streaming with Vercel AI SDK

**Agent**: api  
**Phase**: 2 - Backend Implementation (Parallel)  
**Priority**: High  

## Objective
Replace the WebSocket streaming to frontend with Vercel AI SDK's SSE format, while keeping ALL LangGraph architecture intact. Also update LangGraph agents to use Vercel AI SDK for their internal LLM calls.

## Context
- Currently the system uses WebSocket streaming at `/intelligence/ai/stream` with custom DTOs (`ProcessRequestDto`, `ProcessStreamChunkDto`)
- Keep existing LangGraph supervisor and agent architecture unchanged
- Replace WebSocket endpoints and custom DTOs with Vercel AI SDK's native types:
  - `/intelligence/ai/stream` → `/intelligence/chat` (uses Vercel's `Message[]` format)
  - No more `ProcessRequestDto` - use Vercel's `{ messages: Message[] }`
  - No more `ProcessStreamChunkDto` - use Vercel's `StreamingTextResponse`
- Update agents to use Vercel AI SDK's `generateText`/`generateObject` internally
- Preserve authentication, session management, and organization context (add via headers/body)

## Instructions

### 1. Create New Streaming Endpoint to Replace WebSocket

**Current State**: The existing WebSocket endpoint is at `services/intelligence/routes/ai-stream.routes.ts` using:
```typescript
export const aiStream = api.streamOut<AIStreamRequest, ProcessStreamChunkDto>(
  { path: '/intelligence/ai/stream', method: 'POST', auth: true },
  async (request, stream) => { /* WebSocket logic */ }
);
```

**New Implementation**: Create `/intelligence/chat` endpoint with Vercel AI SDK (e.g., `services/intelligence/routes/chat.ts`):

```typescript
import { createStreamableValue } from 'ai/rsc';
import { StreamingTextResponse } from 'ai';
import { authService } from '../../services/auth.service';
import { logger } from '@/lib/logger';
// Import your EXISTING LangGraph supervisor
import { supervisorGraph } from '@/intelligence/graphs/supervisor';

/**
 * This endpoint REPLACES the existing WebSocket endpoint at /intelligence/ai/stream
 * It receives chat requests and streams responses from LangGraph
 * using Vercel AI SDK's SSE format for the frontend
 * 
 * Migration notes:
 * - Existing frontend WebSocket connections should be updated to use this SSE endpoint
 * - All authentication and session logic from the WebSocket version is preserved
 * - The LangGraph supervisor remains unchanged, only the streaming format changes
 */
export async function POST(request: Request) {
  try {
    // Extract auth and validate (keeping your existing auth)
    const authHeader = request.headers.get('authorization');
    const { organizationId, userId } = await authService.validateToken(authHeader);
    
    // Get messages using Vercel AI SDK's standard format (NOT custom DTOs)
    // Vercel sends: { messages: Message[], ... }
    const { messages, sessionId, config } = await request.json();
    
    // Create a streamable value for Vercel AI SDK
    const stream = createStreamableValue('');
    
    // Invoke your existing LangGraph supervisor with Vercel's Message format
    // Note: messages are already in Vercel AI SDK Message format
    const graphStream = await supervisorGraph.streamEvents(
      {
        messages, // Vercel AI SDK Message[] format
        organizationId,
        userId,
        sessionId,
        config: config || {}
      },
      { version: 'v2' }
    );
    
    // Convert LangGraph stream to Vercel AI SDK format
    (async () => {
      let fullText = '';
      
      for await (const event of graphStream) {
        // Handle different LangGraph event types
        if (event.event === 'on_llm_stream') {
          // Stream token from LangGraph to frontend via Vercel AI SDK
          const token = event.data?.chunk?.text || '';
          fullText += token;
          stream.update(fullText);
        } else if (event.event === 'on_chain_end') {
          // Chain completed
          if (event.name === 'supervisor') {
            stream.done();
          }
        } else if (event.event === 'on_tool_start') {
          // Log tool invocation but don't stream to frontend
          logger.info('Tool started', { 
            tool: event.name,
            organizationId 
          });
        }
      }
    })();
    
    // Return as Vercel AI SDK streaming response (no custom DTOs needed)
    // Vercel handles all the SSE formatting internally
    return new StreamingTextResponse(stream.value);
    
  } catch (error) {
    logger.error('Chat endpoint error', { error });
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' }}
    );
  }
}

```

### 2. Update LangGraph Agents to Use Vercel AI SDK

Update your existing LangGraph agents to use Vercel AI SDK for LLM calls:

```typescript
// services/intelligence/agents/intent-agent.ts
import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';

const IntentSchema = z.object({
  type: z.enum(['workflow', 'question', 'command', 'clarification']),
  requiresWorkflow: z.boolean(),
  confidence: z.number(),
  workflowType: z.string().optional(),
  entities: z.array(z.object({
    type: z.string(),
    value: z.string(),
    confidence: z.number()
  })),
  suggestedActions: z.array(z.string()),
  clarificationNeeded: z.boolean(),
  clarificationPrompts: z.array(z.string()).optional()
});

export class IntentAgent {
  private getSystemPrompt(): string {
    return `You are an advanced intent analysis specialist for an intelligent automation platform.
    
    Your responsibilities:
    1. Accurately classify user intent into specific categories
    2. Identify entities with high precision (documents, workflows, dates, etc.)
    3. Determine if workflow generation is required
    4. Assess confidence levels for all classifications
    5. Suggest follow-up actions when appropriate
    6. Identify when clarification is needed
    
    Intent Classification Guidelines:
    - 'workflow': User wants to create or modify an automation workflow
    - 'question': User is asking for information or status
    - 'command': User wants to execute a specific action
    - 'clarification': User's intent is unclear and requires follow-up
    
    Entity Extraction:
    - Document types: invoices, contracts, forms, reports
    - Workflow elements: triggers, conditions, actions, integrations
    - Temporal: dates, deadlines, frequencies, durations
    - Business entities: departments, systems, processes
    
    Confidence Scoring:
    - 0.9-1.0: Very clear intent with specific details
    - 0.7-0.9: Clear intent but some assumptions needed
    - 0.5-0.7: Ambiguous, multiple interpretations possible
    - Below 0.5: Unclear, clarification required`;
  }
  
  async analyze(messages: any[], context: any = {}) {
    // BEFORE: Direct OpenAI call
    // const response = await openai.chat.completions.create({...})
    
    // AFTER: Using Vercel AI SDK with proper system prompt
    const { object } = await generateObject({
      model: openai('gpt-4-turbo'),
      schema: IntentSchema,
      system: this.getSystemPrompt(),
      messages: [
        ...messages,
        {
          role: 'user',
          content: `Analyze the intent of the most recent message considering the conversation context.
          Organization context: ${JSON.stringify(context.organization || {})}
          User context: ${JSON.stringify(context.user || {})}
          Active workflows: ${JSON.stringify(context.activeWorkflows || [])}`
        }
      ],
      temperature: 0.3,
      max_tokens: 1000
    });
    
    return object;
  }
}

// services/intelligence/agents/workflow-agent.ts  
import { generateObject, streamObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';

const WorkflowSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  trigger: z.object({
    type: z.enum(['manual', 'scheduled', 'event', 'webhook']),
    config: z.any()
  }),
  steps: z.array(z.object({
    id: z.string(),
    name: z.string(),
    type: z.enum(['action', 'condition', 'loop', 'parallel', 'wait']),
    config: z.any(),
    nextSteps: z.array(z.string()),
    errorHandling: z.object({
      retry: z.boolean(),
      maxRetries: z.number(),
      fallbackStep: z.string().optional()
    }).optional()
  })),
  variables: z.record(z.any()),
  outputs: z.array(z.object({
    name: z.string(),
    type: z.string(),
    mapping: z.string()
  })),
  metadata: z.object({
    version: z.string(),
    category: z.string(),
    tags: z.array(z.string()),
    estimatedDuration: z.string(),
    requiredPermissions: z.array(z.string())
  })
});

export class WorkflowAgent {
  private getSystemPrompt(): string {
    return `You are an expert workflow architect for an enterprise automation platform.
    
    Core Responsibilities:
    1. Design complete, production-ready workflows from user requirements
    2. Ensure workflows follow best practices for error handling and recovery
    3. Optimize for efficiency while maintaining clarity
    4. Include proper validation and security considerations
    5. Design with modularity and reusability in mind
    
    Workflow Design Principles:
    - Every workflow must have clear entry and exit points
    - Include error handling at every step that could fail
    - Use parallel execution when steps are independent
    - Add logging and monitoring touchpoints
    - Validate inputs before processing
    - Clean up resources in finally blocks
    
    Step Types:
    - 'action': Performs an operation (API call, database update, file operation)
    - 'condition': Branches based on criteria
    - 'loop': Iterates over collections or until condition met
    - 'parallel': Executes multiple steps simultaneously
    - 'wait': Pauses execution (for time or event)
    
    Error Handling Strategy:
    - Network operations: Retry with exponential backoff
    - Data validation: Fail fast with clear error messages
    - External systems: Circuit breaker pattern for resilience
    - User errors: Provide actionable feedback
    
    Security Requirements:
    - Never expose sensitive data in logs
    - Validate all external inputs
    - Use least privilege for system access
    - Implement audit logging for compliance
    
    Performance Optimization:
    - Batch operations when possible
    - Cache frequently accessed data
    - Use async operations for I/O
    - Implement timeouts for all external calls`;
  }
  
  async generate(intent: any, context: any) {
    // BEFORE: Direct LLM call
    // const response = await anthropic.messages.create({...})
    
    // AFTER: Using Vercel AI SDK with comprehensive system prompt
    const { object } = await generateObject({
      model: openai('gpt-4-turbo'),
      schema: WorkflowSchema,
      system: this.getSystemPrompt(),
      messages: [{
        role: 'user',
        content: `Generate a production-ready workflow based on:
        
        User Intent: ${JSON.stringify(intent)}
        
        Organization Context:
        - Industry: ${context.organization?.industry || 'General'}
        - Size: ${context.organization?.size || 'Medium'}
        - Existing Systems: ${JSON.stringify(context.organization?.systems || [])}
        - Compliance Requirements: ${JSON.stringify(context.organization?.compliance || [])}
        
        Available Resources:
        - Integrations: ${JSON.stringify(context.availableIntegrations || [])}
        - Data Sources: ${JSON.stringify(context.dataSources || [])}
        - User Permissions: ${JSON.stringify(context.userPermissions || [])}
        
        Requirements:
        - Must be idempotent where applicable
        - Include comprehensive error handling
        - Add monitoring and alerting hooks
        - Optimize for ${context.optimizeFor || 'balanced'} (speed/cost/reliability)
        - Support rollback if any step fails`
      }],
      temperature: 0.7,
      max_tokens: 4000
    });
    
    return object;
  }
  
  // For streaming workflow generation
  async *generateStreaming(intent: any, context: any) {
    const { partialObjectStream } = await streamObject({
      model: openai('gpt-4-turbo'),
      schema: WorkflowSchema,
      system: this.getSystemPrompt(),
      messages: [{
        role: 'user',
        content: `Generate workflow for intent: ${JSON.stringify(intent)}\nContext: ${JSON.stringify(context)}`
      }],
      temperature: 0.7
    });
    
    for await (const partial of partialObjectStream) {
      yield partial;
    }
  }
}
```


## Success Criteria
- [ ] All endpoints compile and deploy
- [ ] Streaming works end-to-end
- [ ] Authentication properly validated
- [ ] Sessions created and updated
- [ ] Metrics tracked correctly
- [ ] Error handling works properly
- [ ] SSE fallback functional

## Testing
```bash
# Test main chat endpoint
curl -X POST http://localhost:4000/intelligence/chat \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {"role": "user", "content": "Hello"}
    ]
  }'

# Test assistant endpoint
curl -X POST http://localhost:4000/intelligence/assistant \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: text/event-stream" \
  -d '{"messages": [{"role": "user", "content": "Hello"}]}'

# Test completion endpoint
curl -X POST http://localhost:4000/intelligence/completion \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"prompt": "Complete this: The weather is"}'
```

## Notes
- Ensure proper error boundaries for streaming
- Implement request timeouts
- Add request/response logging for debugging
- Monitor memory usage during long streams
- Consider implementing stream compression