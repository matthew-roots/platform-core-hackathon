# Intelligence Service TypeScript Client

A comprehensive TypeScript client for the Platform Core Intelligence Service that provides type-safe API calls, WebSocket streaming support, and advanced features like reconnection logic and event handling.

## Features

- 🔒 **Type-safe API calls** - Full TypeScript support with generated types
- 🌊 **WebSocket streaming** - Real-time streaming responses with event emitters
- 🔑 **Authentication** - Support for API key authentication
- 🔄 **Reconnection logic** - Automatic reconnection with exponential backoff
- 📊 **Progress tracking** - Built-in progress tracking for streaming operations
- 🛡️ **Error handling** - Comprehensive error handling and retry mechanisms
- 📦 **Batch operations** - Support for concurrent API calls
- 🎯 **Event-driven** - Event emitters for streaming responses

## Installation

The client is built on top of Encore's generated TypeScript client and uses the intelligence service DTOs for type safety.

```typescript
import IntelligenceClient, {
  IntelligenceStreamingClient,
  LocalBaseURL,
  Environment,
} from "./intelligence-client";
```

## Quick Start

### Basic Setup

```typescript
import IntelligenceClient, { LocalBaseURL } from "./intelligence-client";

// Create client with API key
const client = new IntelligenceClient(LocalBaseURL, {
  apiKey: "your-api-key-here",
  debug: true, // Enable debug logging
});
```

### Simple API Call

```typescript
const response = await client.processRequest({
  session_id: "session-123",
  organization_id: "organization-456",
  user_id: "user-789",
  message: "Create a workflow for processing orders",
  conversation_step: "initial_request",
  context: { domain: "ecommerce" },
});

console.log("Response:", response.message);
console.log("Action:", response.action);
console.log("Ready to deploy:", response.ready_to_deploy);
```

### WebSocket Streaming

```typescript
const streamingClient = client.createStreamingClient();

// Set up event listeners
streamingClient.on("chunk", (chunk) => {
  console.log("Received:", chunk.delta);
  // Update your UI in real-time
});

streamingClient.on("complete", (finalResponse) => {
  console.log("Complete:", finalResponse.content);
});

streamingClient.on("error", (error) => {
  console.error("Streaming error:", error);
});

// Start streaming
await streamingClient.connect({
  session_id: "session-123",
  organization_id: "organization-456",
  user_id: "user-789",
  message: "Create a complex workflow with multiple steps",
  conversation_step: "workflow_creation",
});
```

## API Reference

### IntelligenceClient

The main client class that provides access to all intelligence service endpoints.

#### Constructor

```typescript
new IntelligenceClient(baseURL: BaseURL, options?: IntelligenceClientOptions)
```

- `baseURL`: The base URL for the service (use `LocalBaseURL` for local development)
- `options`: Client configuration options

#### Options

```typescript
interface IntelligenceClientOptions {
  apiKey?: string; // API key for authentication
  maxReconnectAttempts?: number; // Max WebSocket reconnection attempts (default: 3)
  reconnectInterval?: number; // Reconnection interval in ms (default: 1000)
  debug?: boolean; // Enable debug logging (default: false)
  fetcher?: Fetcher; // Custom fetch function
  requestInit?: RequestInit; // Default request options
}
```

### Core Methods

#### Process Methods

```typescript
// Process a request (non-streaming)
async processRequest(request: ProcessRequestDto): Promise<ProcessResponseDto>

// Create a streaming client for real-time responses
createStreamingClient(): IntelligenceStreamingClient
```

#### Analysis Methods

```typescript
// Analyze user intent
async analyzeIntent(request: IntentAnalysisRequestDto): Promise<IntentAnalysisResponseDto>

// Analyze text content
async analyzeText(request: { text: string; context?: Record<string, any> }): Promise<any>

// Extract structured data from text
async extractStructuredData(request: { text: string; schema?: Record<string, any> }): Promise<any>
```

#### Recommendation Methods

```typescript
// Generate workflow recommendations
async generateRecommendations(request: RecommendationRequestDto): Promise<RecommendationResponseDto>

// Get optimization suggestions
async getOptimizationSuggestions(request: { workflow_spec: Record<string, any>; context?: Record<string, any> }): Promise<any>

// Get template recommendations
async getTemplateRecommendations(request: { requirements: Record<string, any>; organization_id: string }): Promise<any>
```

#### Synthesis Methods

```typescript
// Synthesize response from multiple inputs
async synthesizeResponse(request: SynthesisRequestDto): Promise<SynthesisResponseDto>

// Generate comprehensive report
async generateComprehensiveReport(request: { data: Record<string, any>; format?: string }): Promise<any>

// Generate next steps
async generateNextSteps(request: { context: Record<string, any>; goal?: string }): Promise<any>
```

#### Session Management

```typescript
// Get session information
async getSessionInfo(sessionId: string): Promise<SessionInfoResponseDto>

// Clear a session
async clearSession(sessionId: string): Promise<{ success: boolean }>

// Update session context
async updateSessionContext(sessionId: string, context: Record<string, any>): Promise<{ success: boolean }>

// List user sessions
async listUserSessions(userId: string, organizationId: string): Promise<SessionInfoResponseDto[]>

// Cleanup old sessions
async cleanupSessions(organizationId: string, maxAge?: number): Promise<{ cleaned: number }>
```

#### Health & Metrics

```typescript
// Health check
async healthCheck(): Promise<HealthResponseDto>

// Readiness check
async readinessCheck(): Promise<{ ready: boolean; status: string }>

// Liveness check
async livenessCheck(): Promise<{ alive: boolean; status: string }>

// Get service capabilities
async getCapabilities(): Promise<{ features: string[]; models: string[]; limitations: Record<string, any>; version: string }>

// Get service version
async getVersion(): Promise<{ version: string; build: string; timestamp: string }>

// Get metrics
async getMetrics(): Promise<MetricsResponseDto>

// Get performance metrics
async getPerformanceMetrics(): Promise<any>

// Get usage analytics
async getUsageAnalytics(timeRange?: { start: string; end: string }): Promise<any>

// Reset metrics
async resetMetrics(): Promise<{ success: boolean }>

// Export metrics
async exportMetrics(format?: 'json' | 'csv'): Promise<any>
```

### IntelligenceStreamingClient

WebSocket-based streaming client for real-time responses.

#### Events

```typescript
interface StreamingEvents {
  chunk: (chunk: ProcessStreamChunkDto) => void; // New chunk received
  complete: (finalResponse: ProcessStreamChunkDto) => void; // Streaming complete
  error: (error: Error) => void; // Error occurred
  connect: () => void; // Connected to WebSocket
  disconnect: () => void; // Disconnected from WebSocket
  reconnect: (attempt: number) => void; // Reconnection attempt
}
```

#### Methods

```typescript
// Connect to streaming endpoint
async connect(request: ProcessRequestDto): Promise<void>

// Disconnect from streaming endpoint
disconnect(): void

// Check if connected
isConnectedToStream(): boolean
```

## Data Types

### Core Request/Response Types

```typescript
interface ProcessRequestDto {
  session_id: string;
  organization_id: string;
  user_id: string;
  message: string;
  conversation_step: string;
  context?: Record<string, any>;
  stream?: boolean;
}

interface ProcessResponseDto {
  message: string;
  action: string;
  workflow_spec?: Record<string, any>;
  recommendations?: Array<Record<string, any>>;
  analytics_insights?: Record<string, any>;
  conversation_context: {
    step: string;
    intent?: string;
    confidence: number;
  };
  ready_to_deploy?: boolean;
}

interface ProcessStreamChunkDto {
  delta: string; // Incremental content
  content: string; // Full content so far
  finished: boolean; // Whether streaming is complete
  action?: string; // Current action being performed
  workflowSpec?: Record<string, any>; // Generated workflow specification
  recommendations?: Array<Record<string, any>>; // Recommendations
  analyticsInsights?: Record<string, any>; // Analytics insights
  conversation_context?: {
    // Conversation context
    step: string;
    intent?: string;
    confidence: number;
  };
  ready_to_deploy?: boolean; // Whether workflow is ready for deployment
  finishReason?: string; // Reason for completion
  processingTime?: number; // Processing time in milliseconds
}
```

### Authentication

The client supports API key authentication through the `x-api-key` header:

```typescript
const client = new IntelligenceClient(LocalBaseURL, {
  apiKey: "sk_your_api_key_here",
});
```

API keys can be generated through the identity service and should have appropriate permissions for the intelligence service endpoints.

## Environment Configuration

### Local Development

```typescript
import { LocalBaseURL } from "./intelligence-client";
const client = new IntelligenceClient(LocalBaseURL, {
  apiKey: "local-api-key",
});
```

### Production

```typescript
import { Environment } from "./intelligence-client";
const client = new IntelligenceClient(Environment("production"), {
  apiKey: process.env.INTELLIGENCE_API_KEY,
});
```

## Error Handling

The client provides comprehensive error handling:

```typescript
import { APIError, isAPIError } from "./intelligence-client";

try {
  const response = await client.processRequest(request);
} catch (error) {
  if (isAPIError(error)) {
    console.log("API Error:", error.code, error.message);
    console.log("Status:", error.status);
    console.log("Details:", error.details);
  } else {
    console.log("Network/Other Error:", error.message);
  }
}
```

### Retry Logic

Implement retry logic for network failures:

```typescript
async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000,
): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt === maxRetries) throw error;

      const delay = baseDelay * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw new Error("Max retries exceeded");
}

// Usage
const response = await retryWithBackoff(() => client.processRequest(request));
```

## Examples

Comprehensive examples are available in the `/examples` directory:

- `basicClientSetup()` - Basic client configuration
- `processRequestExample()` - Simple API calls
- `streamingExample()` - WebSocket streaming
- `intentAnalysisExample()` - Intent analysis
- `recommendationsExample()` - Workflow recommendations
- `sessionManagementExample()` - Session management
- `healthAndMetricsExample()` - Health monitoring
- `errorHandlingExample()` - Error handling patterns
- `batchOperationsExample()` - Concurrent operations
- `advancedStreamingExample()` - Advanced streaming with progress tracking

## Best Practices

### 1. Session Management

Always use consistent session IDs for related conversations:

```typescript
const sessionId = `user-${userId}-${Date.now()}`;
// Use the same sessionId for related requests
```

### 2. Context Preservation

Include relevant context in requests:

```typescript
const context = {
  domain: "ecommerce",
  user_role: "admin",
  previous_workflows: ["order-processing", "inventory-sync"],
  preferences: { notification_enabled: true },
};
```

### 3. Streaming for Long Operations

Use streaming for complex workflow generation:

```typescript
// Use streaming for complex operations
if (
  request.message.includes("complex") ||
  request.message.includes("workflow")
) {
  const streamingClient = client.createStreamingClient();
  await streamingClient.connect(request);
} else {
  // Use regular API for simple requests
  const response = await client.processRequest(request);
}
```

### 4. Error Recovery

Implement graceful degradation:

```typescript
try {
  const streamingClient = client.createStreamingClient();
  await streamingClient.connect(request);
} catch (streamingError) {
  console.warn("Streaming failed, falling back to regular API");
  const response = await client.processRequest(request);
  return response;
}
```

### 5. Resource Cleanup

Always clean up resources:

```typescript
const streamingClient = client.createStreamingClient();
try {
  await streamingClient.connect(request);
  // Handle streaming...
} finally {
  streamingClient.disconnect();
}
```

## Troubleshooting

### Common Issues

1. **WebSocket Connection Fails**

   - Check that the service is running on the correct port
   - Verify API key has proper permissions
   - Ensure firewall/proxy allows WebSocket connections

2. **Authentication Errors**

   - Verify API key is valid and not expired
   - Check that the key has intelligence service permissions
   - Ensure the key is for the correct tenant

3. **Streaming Disconnects**

   - Check network stability
   - Verify the request parameters are valid
   - Monitor server logs for issues

4. **Type Errors**
   - Ensure you're using the latest version of the client
   - Check that request objects match the expected interfaces
   - Verify context objects don't contain circular references

### Debug Mode

Enable debug logging to troubleshoot issues:

```typescript
const client = new IntelligenceClient(LocalBaseURL, {
  apiKey: "your-key",
  debug: true, // Enables detailed logging
});
```

## License

This client is part of the Platform Core project and follows the same licensing terms.
