# Intelligence Service Streaming API

## Overview

The Intelligence Service now supports streaming responses through Server-Sent Events (SSE), enabling real-time, progressive responses for improved user experience during AI-powered conversations and workflow generation.

## New API Endpoints

### Streaming Process Endpoint

**POST** `/intelligence/process/stream`

Returns streaming responses using Encore.ts's `api.streamOut` for real-time user interaction.

## Implementation Details

### 1. Updated DTOs

#### ProcessRequestDto
- Added optional `stream?: boolean` field to enable streaming mode

#### New Streaming DTOs
- `ProcessStreamChunkDto`: Individual stream chunks with delta updates
- `ProcessStreamResponseDto`: Stream response wrapper with metadata

```typescript
interface ProcessStreamChunkDto {
  delta: string;                    // New content in this chunk
  content: string;                  // Accumulated content so far
  finished: boolean;                // Whether this is the final chunk
  action?: string;                  // Action type (on final chunk)
  workflow_spec?: Record<string, any>;  // Workflow specification (if applicable)
  recommendations?: Array<Record<string, any>>;  // Recommendations (if applicable)
  conversation_context?: {          // Conversation state (on final chunk)
    step: string;
    intent?: string;
    confidence: number;
  };
  ready_to_deploy?: boolean;        // Deployment readiness (on final chunk)
  finishReason?: string;            // Reason for completion
  processingTime?: number;          // Processing time in milliseconds
}
```

### 2. Service Layer Updates

#### IntelligenceService
- Added `processStreamingRequest()` method
- Integrated with LLM streaming service for real-time AI responses
- Smart streaming detection based on conversation state
- Progressive chunk generation with proper state management

#### Key Features:
- **LLM Integration**: Uses streaming LLM service for complex conversational states
- **Progressive Streaming**: Simulates streaming for non-LLM responses
- **State Management**: Maintains conversation state throughout streaming
- **Error Handling**: Graceful error streams with proper error chunks
- **Context Management**: Updates conversation context after streaming completes

### 3. HTTP Streaming Endpoint

#### Features:
- **Authentication**: Same auth requirements as non-streaming endpoint
- **Validation**: Full input validation with sanitization
- **Metrics**: Proper metrics collection for streaming requests
- **Error Handling**: SSE-compatible error responses
- **Tenant Isolation**: Respects tenant boundaries

#### Stream Processing:
```typescript
// Stream response chunks to client
for await (const chunk of streamResponse.stream) {
  await stream.send(chunk);
  
  if (chunk.finished) {
    // Log completion and break
    break;
  }
}
await stream.close();
```

### 4. Client Usage Examples

#### JavaScript/TypeScript Client
```javascript
const response = await fetch('/intelligence/process/stream', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-api-key',
    'Accept': 'text/event-stream'
  },
  body: JSON.stringify({
    session_id: 'session_123',
    tenant_id: 'tenant_456',
    user_id: 'user_789',
    message: 'Create a data processing workflow',
    conversation_step: 'requirements_gathering',
    context: {},
    stream: true
  })
});

const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  
  const chunk = decoder.decode(value);
  const data = JSON.parse(chunk);
  
  // Update UI with delta content
  updateUI(data.delta);
  
  if (data.finished) {
    // Handle final response with complete data
    handleFinalResponse(data);
    break;
  }
}
```

#### cURL Example
```bash
curl -X POST http://localhost:4000/intelligence/process/stream \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -H "Accept: text/event-stream" \
  -d '{
    "session_id": "session_123",
    "tenant_id": "tenant_456",
    "user_id": "user_789", 
    "message": "Create a workflow for data processing",
    "conversation_step": "requirements_gathering",
    "context": {},
    "stream": true
  }'
```

## Advanced Features

### Smart Streaming Detection
The service automatically determines when to use LLM streaming vs. simulated streaming:

- **LLM Streaming States**: `analyzing_intent`, `gathering_requirements`, `creating_workflow`, `reviewing_workflow`
- **Confidence Threshold**: Only uses LLM streaming when intent confidence > 0.5
- **Fallback**: Progressive word-by-word streaming for other states

### State-Based Response Enhancement
Different conversation states include different metadata in final chunks:

- **Creating Workflow**: Includes `workflow_spec`
- **Generating Recommendations**: Includes `recommendations` array
- **Deploying**: Includes deployment status and `ready_to_deploy` flag

### Error Handling
- Graceful error streams with proper SSE format
- Error chunks include `finishReason: 'error'`
- Fallback error messages for client safety
- Proper HTTP status codes and error logging

## Performance Considerations

### Concurrency
- Streaming requests are properly isolated per session
- State machines are managed per session to prevent conflicts
- LLM streaming service handles concurrent requests efficiently

### Resource Management
- Streams are properly closed after completion or error
- Context and session state are updated atomically
- Memory-efficient chunk processing without buffering entire responses

### Rate Limiting
- Streaming requests are subject to same rate limits as regular requests
- Metrics tracking includes streaming-specific data points
- Processing time tracked per chunk for performance monitoring

## Testing

### Unit Tests
- `streaming.test.ts`: Core streaming service functionality
- `streaming-integration.test.ts`: HTTP endpoint integration tests
- Tests cover happy path, error handling, and state management

### Test Coverage
- Stream chunk structure validation
- Error handling and recovery
- State-based response enhancement
- Processing time tracking
- Conversation context management

## Monitoring and Metrics

### New Metrics
- Streaming request count
- Average streaming response time
- Stream completion rates
- Error rates for streaming vs. non-streaming

### Logging
- Enhanced logging for streaming requests
- Request/response correlation with unique request IDs
- Performance tracking for streaming operations
- Error context preservation for debugging

## Migration Guide

### For Existing Clients
- Non-streaming endpoint remains unchanged: `/intelligence/process`
- Opt-in streaming by using new endpoint: `/intelligence/process/stream`
- Same authentication and request format
- Response format enhanced but backward compatible

### For New Integrations
- Use streaming endpoint for real-time user interfaces
- Implement proper stream handling with error recovery
- Handle both delta updates and final complete responses
- Consider client-side buffering for smooth UI updates

## Security Considerations

### Authentication
- Same authentication requirements as non-streaming endpoints
- API key and Bearer token support
- Tenant isolation maintained throughout streaming

### Data Protection
- Streaming responses respect tenant boundaries
- No data leakage between concurrent streams
- Proper sanitization of streamed content
- Session isolation for concurrent users

## Future Enhancements

### Planned Features
- WebSocket support for bidirectional streaming
- Stream compression for large responses
- Client-side buffering strategies
- Advanced error recovery mechanisms
- Streaming analytics and insights

### Performance Optimizations
- HTTP/2 server push for critical chunks
- Adaptive chunk sizing based on content type
- Connection pooling for streaming requests
- Caching strategies for frequently streamed content

## Troubleshooting

### Common Issues
1. **Stream Not Starting**: Check authentication and endpoint URL
2. **Incomplete Streams**: Verify error handling and network stability  
3. **High Latency**: Review LLM service performance and chunking strategy
4. **Memory Issues**: Ensure proper stream cleanup and chunk processing

### Debug Information
- Request ID tracking for stream correlation
- Processing time metrics per chunk
- State machine transitions logging
- LLM service integration status