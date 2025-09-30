# PROMPT 02_02: Implement Encore Streaming Endpoint

**Agent**: api
**Phase**: 2 - Backend Implementation
**Priority**: High

## Objective
Implement the Encore.ts streaming endpoint using `api.streamInOut` for bidirectional communication with the Vercel AI SDK agent.

## Context
- Use Encore.ts `api.streamInOut` for bidirectional streaming
- Integrate with the `invokeAgent` function from 02_01
- Handle connection lifecycle and error cases
- Support multiple concurrent client connections

## Instructions

### 1. Create Encore Streaming Endpoint

Create the main streaming endpoint using Encore's `api.streamInOut` pattern (e.g., `services/intelligence/routes/chat.routes.ts`):

```typescript
// services/intelligence/routes/chat.routes.ts
import { api } from '~encore/api';
import type { StreamInOut } from '~encore/types';
import { invokeAgent, type InMessage, type OutMessage } from '../agents/workflow-agent';
import { authService } from '../../auth/auth.service';
import { logger } from '../../shared/logger';

/**
 * Bidirectional streaming endpoint for AI chat using Encore's api.streamInOut
 * This pattern allows real-time communication between client and server
 */
export const chat = api.streamInOut<InMessage, OutMessage>({
  path: "/v1/chat",
  expose: true,
  auth: true,  // Encore handles auth validation
}, async (stream) => {
  // Generate unique connection ID for tracking
  const connectionId = `conn_${Date.now()}_${Math.random().toString(36).substring(7)}`;

  logger.info('Chat connection established', { connectionId });

  try {
    // Listen for incoming messages from the client
    for await (const message of stream) {
      if (message.type === 'chat_message') {
        // Invoke the AI agent with the messages
        await invokeAgent(message.payload.messages, stream);
      }
    }
  } catch (error) {
    logger.error('Chat stream error', { connectionId, error });
    // Send error message through the stream
    stream.send({
      type: 'ai_stream_part',
      payload: {
        type: 'error',
        error: error instanceof Error ? error.message : 'Stream error occurred'
      }
    });
  } finally {
    logger.info('Chat connection closed', { connectionId });
  }
});

```

### 2. Alternative Pattern: SSE Endpoint for Frontend Compatibility

If the frontend requires Server-Sent Events (SSE) instead of bidirectional streaming, you can use `api.streamOut`:

```typescript
// services/intelligence/routes/chat-sse.routes.ts
import { api } from '~encore/api';
import { streamText } from 'ai';
import { openai } from '@ai-sdk/openai';
import type { Stream } from '~encore/types';

interface ChatRequest {
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
  }>;
}

interface StreamChunk {
  type: 'text' | 'tool_call' | 'tool_result' | 'finish' | 'error';
  content?: string;
  toolCall?: {
    id: string;
    name: string;
    args: any;
  };
  toolResult?: {
    id: string;
    result: any;
  };
  error?: string;
}

// Server-Sent Events endpoint for unidirectional streaming
export const chatSSE = api.streamOut<ChatRequest, StreamChunk>({
  path: "/v1/chat/sse",
  expose: true,
  auth: true,
}, async (request, stream) => {
  try {
    const result = streamText({
      model: openai('gpt-4o'),
      system: `You are an AI assistant helping with workflow automation.`,
      messages: request.messages,
      temperature: 0.7,
    });

    // Stream the AI response chunks to the client
    for await (const part of result.textStream) {
      stream.send({
        type: 'text',
        content: part,
      });
    }

    // Send finish signal
    stream.send({ type: 'finish' });
  } catch (error) {
    stream.send({
      type: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

```


## Success Criteria
- [ ] Encore streaming endpoints compile and deploy successfully
- [ ] Bidirectional streaming works with `api.streamInOut`
- [ ] SSE streaming works with `api.streamOut`
- [ ] Vercel AI SDK integration streams tokens correctly
- [ ] Error handling propagates through streams
- [ ] Authentication is validated by Encore
- [ ] Connection lifecycle is properly managed

## Testing

### Testing Bidirectional Streaming Endpoint
```typescript
// Test client for bidirectional streaming
import { client } from '~encore/clients';

async function testBidirectionalChat() {
  const stream = await client.intelligence.chat();

  // Send message to AI
  await stream.send({
    type: 'chat_message',
    payload: {
      messages: [
        { role: 'user', content: 'Create a data processing workflow' }
      ]
    }
  });

  // Listen for AI responses
  for await (const message of stream) {
    console.log('AI response:', message);
    if (message.payload.type === 'finish') {
      break;
    }
  }
}
```

### Testing SSE Endpoint
```bash
# Test SSE endpoint with curl
curl -X POST http://localhost:4000/v1/chat/sse \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  -d '{
    "messages": [
      {"role": "user", "content": "Help me build a data processing workflow"}
    ]
  }'
```

## Notes
- Encore handles WebSocket upgrades automatically for `api.streamInOut`
- The bidirectional pattern allows real-time interaction with the AI
- SSE pattern is simpler but only supports server-to-client streaming
- Vercel AI SDK's `fullStream` provides all stream parts including tool calls
- Error handling should gracefully close streams on failure