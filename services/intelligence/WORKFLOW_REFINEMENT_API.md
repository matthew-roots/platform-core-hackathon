# Workflow Refinement API Documentation

## Overview

The Intelligence Service now supports incremental workflow refinement, allowing users to iteratively improve existing workflows without replacing them entirely. This ensures that workflow revisions are properly tracked and previous work is preserved.

## Key Features

- **Incremental Updates**: Refine existing workflows without losing previous functionality
- **Revision Tracking**: Complete history of all workflow changes with version control
- **State Persistence**: Redis-backed checkpointing ensures no loss of workflow state
- **Parallel Streaming**: Text responses and workflow updates stream simultaneously

## API Endpoints

### POST `/intelligence/process/stream`

Main streaming endpoint that supports both new workflow creation and refinement.

#### Request Body

```json
{
  "message": "Add error handling to the workflow",
  "sessionId": "unique-session-id",
  "userId": "user-id",
  "tenantId": "tenant-id",
  "conversation_step": "refinement",
  "context": {
    "currentWorkflow": {
      "id": "existing-workflow-id",
      "name": "Existing Workflow",
      "version": "1.0.0",
      "specVersion": "0.8",
      "states": [...],
      "functions": [...]
    },
    "refinementContext": {
      "isRefinement": true,
      "baseWorkflowId": "existing-workflow-id",
      "baseVersion": "1.0.0",
      "isIncremental": true
    }
  }
}
```

#### Key Parameters

- **conversation_step**: Set to `"refinement"` to trigger refinement mode
- **context.currentWorkflow**: The complete current workflow specification to refine
- **context.refinementContext**: Metadata about the refinement operation
  - `isRefinement`: Boolean indicating refinement mode
  - `baseWorkflowId`: ID of the workflow being refined
  - `baseVersion`: Current version of the workflow
  - `isIncremental`: Whether to preserve existing functionality (should be `true`)

#### Response Stream

The endpoint returns Server-Sent Events (SSE) with the following chunk structure:

```typescript
interface ProcessStreamChunkDto {
  type: 'text' | 'workflow' | 'complete';
  delta: string;                    // Incremental text content
  content: string;                   // Accumulated text content
  workflowSpec?: any;               // Updated workflow specification
  workflowChunk?: {                 // Progressive workflow updates
    phase: string;
    component: string;
    data: any;
    progress: number;
  };
  revisionContext?: {               // Revision tracking information
    isRefinement: boolean;
    baseWorkflowId: string;
    baseVersion: string;
    currentVersion: string;
    changeType: 'incremental' | 'major';
    changeCount: number;
    preservedStates: number;
    newStates: number;
  };
  finished: boolean;
  processingTime: number;
}
```

## Refinement Behavior

### Automatic Detection

The system automatically detects refinement intent when:
- The message contains refinement keywords (add, modify, update, change, remove, etc.)
- A `currentWorkflow` is provided in the context
- The conversation step is set to `"refinement"`
- Previous workflow drafts exist in the session

### Refinement Keywords

The following keywords trigger refinement mode:
- **Addition**: add, include, also, additionally, extend
- **Modification**: modify, update, change, adjust, refine, enhance, improve
- **Removal**: remove, delete, exclude, drop
- **Correction**: fix, correct, actually, instead, rather

### LLM Behavior

When refining, the LLM:
1. **Preserves** the workflow ID and base structure
2. **Maintains** all existing states unless explicitly asked to remove them
3. **Increments** the version number (e.g., 1.0.0 → 1.1.0)
4. **Adds** new functionality without breaking existing flows
5. **Documents** changes in the revision history

## State Management

### Redis Checkpointing

The service uses Redis for fast session state with automatic fallback:

```typescript
// State is automatically persisted
const checkpointer = new RedisCheckpointer();
// 24-hour TTL for session data
// Automatic fallback to in-memory if Redis unavailable
```

### Workflow Revision History

Each refinement creates a new draft in the state:

```typescript
interface WorkflowDraft {
  version: number;
  generatedAt: string;
  triggerMessage: string;
  specification: WorkflowSpec;
  changes?: string[];           // List of changes made
  refinementNotes?: string;      // Context about the refinement
}
```

## Client Integration

### JavaScript/TypeScript Example

```typescript
async function refineWorkflow(currentWorkflow: any, refinementRequest: string) {
  const response = await fetch('http://localhost:4000/intelligence/process/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': 'your-api-key'
    },
    body: JSON.stringify({
      message: refinementRequest,
      sessionId: 'session-123',
      userId: 'user-456',
      tenantId: 'tenant-789',
      conversation_step: 'refinement',
      context: {
        currentWorkflow: currentWorkflow,
        refinementContext: {
          isRefinement: true,
          baseWorkflowId: currentWorkflow.id,
          baseVersion: currentWorkflow.version,
          isIncremental: true
        }
      }
    })
  });

  // Process streaming response
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    const chunk = decoder.decode(value);
    const lines = chunk.split('\n');
    
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = JSON.parse(line.slice(6));
        
        // Handle text updates
        if (data.delta) {
          console.log('Assistant:', data.delta);
        }
        
        // Handle workflow updates
        if (data.workflowSpec) {
          console.log('Updated workflow:', data.workflowSpec);
        }
        
        // Check revision context
        if (data.revisionContext) {
          console.log('Revision info:', data.revisionContext);
        }
      }
    }
  }
}
```

### React Integration Example

```jsx
function WorkflowRefinementChat() {
  const [currentWorkflow, setCurrentWorkflow] = useState(initialWorkflow);
  const [messages, setMessages] = useState([]);
  
  const handleRefinement = async (userMessage) => {
    // Add user message to chat
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    
    // Send refinement request
    const response = await fetch('/intelligence/process/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey
      },
      body: JSON.stringify({
        message: userMessage,
        sessionId: sessionId,
        userId: userId,
        tenantId: tenantId,
        conversation_step: 'refinement',
        context: {
          currentWorkflow: currentWorkflow,
          refinementContext: {
            isRefinement: true,
            baseWorkflowId: currentWorkflow.id,
            baseVersion: currentWorkflow.version,
            isIncremental: true
          }
        }
      })
    });
    
    // Process streaming response
    const reader = response.body.getReader();
    let assistantMessage = '';
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      // Parse and handle chunks
      const text = new TextDecoder().decode(value);
      const data = parseSSE(text);
      
      if (data.delta) {
        assistantMessage += data.delta;
      }
      
      if (data.workflowSpec) {
        setCurrentWorkflow(data.workflowSpec);
      }
    }
    
    // Add assistant response
    setMessages(prev => [...prev, { 
      role: 'assistant', 
      content: assistantMessage 
    }]);
  };
  
  return (
    <div>
      <WorkflowVisualizer workflow={currentWorkflow} />
      <ChatInterface 
        messages={messages} 
        onSendMessage={handleRefinement}
      />
    </div>
  );
}
```

## Best Practices

### 1. Always Include Current Workflow

When requesting refinements, always include the complete current workflow in the context:

```json
{
  "context": {
    "currentWorkflow": { /* complete workflow spec */ }
  }
}
```

### 2. Use Specific Refinement Language

Be specific about what changes you want:
- ✅ "Add error handling to the payment processing state"
- ✅ "Remove the inventory check state"
- ✅ "Change the validation timeout to 30 seconds"
- ❌ "Make it better" (too vague)

### 3. Track Revision History

Monitor the revision context in responses to track changes:

```typescript
if (data.revisionContext) {
  console.log(`Version: ${data.revisionContext.currentVersion}`);
  console.log(`Changes: ${data.revisionContext.changeCount}`);
  console.log(`New states: ${data.revisionContext.newStates}`);
}
```

### 4. Handle Streaming Properly

Process both text and workflow updates in parallel:

```typescript
// Handle both text and workflow updates
for await (const chunk of streamResponse) {
  if (chunk.type === 'text') {
    updateChatUI(chunk.delta);
  }
  if (chunk.type === 'workflow') {
    updateWorkflowVisualization(chunk.workflowChunk);
  }
}
```

## Error Handling

### Common Errors

1. **Missing Current Workflow**
   ```json
   {
     "error": "Refinement requested but no current workflow provided"
   }
   ```
   Solution: Include `currentWorkflow` in the context

2. **Invalid Workflow Structure**
   ```json
   {
     "error": "Current workflow validation failed"
   }
   ```
   Solution: Ensure the workflow follows Serverless Workflow 1.0.0 spec

3. **Session Not Found**
   ```json
   {
     "error": "Session state not found or expired"
   }
   ```
   Solution: Use a consistent `sessionId` or start a new session

## Testing

### Unit Tests

Run the workflow refinement tests:

```bash
cd services
encore test intelligence/backend/test/workflow-refinement.test.ts
```

### Integration Testing

Test the complete refinement flow:

```bash
# Start the service
make dev

# In another terminal, run the test HTML
open services/test-workflow-refinement-ux.html
```

### Manual Testing with cURL

```bash
# Create initial workflow
curl -X POST http://localhost:4000/intelligence/process/stream \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "message": "Create a payment processing workflow",
    "sessionId": "test-session",
    "userId": "test-user",
    "tenantId": "test-tenant"
  }'

# Refine the workflow
curl -X POST http://localhost:4000/intelligence/process/stream \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "message": "Add error handling for payment failures",
    "sessionId": "test-session",
    "userId": "test-user",
    "tenantId": "test-tenant",
    "conversation_step": "refinement",
    "context": {
      "currentWorkflow": { 
        "id": "payment-workflow",
        "name": "Payment Processing",
        "version": "1.0.0",
        "states": [...]
      },
      "refinementContext": {
        "isRefinement": true,
        "baseWorkflowId": "payment-workflow",
        "baseVersion": "1.0.0",
        "isIncremental": true
      }
    }
  }'
```

## Architecture

### Components

1. **Redis Checkpointer**: Persistent session state with 24-hour TTL
2. **Workflow Revision Manager**: Tracks all workflow versions and changes
3. **Refinement Prompt Templates**: Structured prompts for incremental updates
4. **Enhanced Streaming Node**: Parallel processing of text and workflow generation
5. **State Synchronization**: Ensures consistency across parallel streams

### Data Flow

```
User Request with currentWorkflow
        ↓
Session State Load (Redis)
        ↓
Refinement Detection
        ↓
Parallel Processing:
  ├── Text Generation (explanation)
  └── Workflow Refinement (updates)
        ↓
Merge Streams
        ↓
Stream to Client with Revision Context
        ↓
Persist Updated State (Redis)
```

## Migration from Previous Version

If you have existing workflows without revision tracking:

1. Include the workflow as `currentWorkflow` in your first refinement request
2. The system will automatically create the revision history
3. Subsequent refinements will track all changes

## Troubleshooting

### Workflow Not Updating

- Verify `currentWorkflow` is included in the request
- Check that `conversation_step` is set to `"refinement"`
- Ensure the refinement message contains clear change instructions

### Lost Session State

- Redis connection issues will fallback to in-memory storage
- Sessions expire after 24 hours
- Use consistent `sessionId` values across requests

### Streaming Issues

- Ensure proper SSE parsing on the client
- Handle both text and workflow chunks
- Check for `finished: true` to know when streaming completes

## Support

For issues or questions about the Workflow Refinement API:
- Check the test files: `services/intelligence/backend/test/workflow-refinement.test.ts`
- Review examples: `services/test-workflow-refinement-ux.html`
- Check logs: `encore logs --service=intelligence`