# xState Event Bus Architecture with AI Tool Calling - Integration Guide

## Overview

This document provides a comprehensive guide to the event-driven architecture we've built using xState machines and actors that function as an event bus, with integrated AI tool calling capabilities for workflow canvas manipulation.

## Architecture Components

### 1. Global Event Bus System (`/frontend/app/lib/state/`)

**Core Files:**

- `types.ts` - Complete type definitions for the global state system
- `globalEventBusMachine.ts` - Central state machine orchestrating all application state
- `canvasActor.ts` - Canvas-specific operations and React Flow integration utilities
- `chatActor.ts` - AI chat interactions, tool execution, and streaming management
- `GlobalStateProvider.tsx` - React context provider and specialized hooks

**Key Features:**

- Hierarchical state management with canvas, chat, UI, and history states
- Event-driven communication between all application components
- Undo/redo functionality across all state changes
- Canvas integration with React Flow utilities and validation
- AI streaming chat with WebSocket connections
- Tool calling framework for AI-to-canvas interactions

### 2. Backend AI Integration (`/services/intelligence/backend/`)

**Core Files:**

- `routes/enhanced-websocket.routes.ts` - Enhanced WebSocket endpoint with tool calling
- `services/tool-calling.service.ts` - Comprehensive tool definitions for canvas manipulation
- `dto/` - Data transfer objects for API communication

**Key Features:**

- WebSocket streaming with tool call support
- AI-powered workflow generation using OpenAI GPT-4
- Structured tool calling for canvas operations
- Real-time bidirectional communication
- Error handling and reconnection logic

### 3. Frontend Components

**Core Files:**

- `components/ChatIntegrationTest.tsx` - Complete integration testing interface
- `lib/state/EnhancedWorkflowEditor.tsx` - React Flow integration with global state

**Key Features:**

- Real-time chat interface with AI
- Canvas manipulation through natural language
- Integration testing tools
- Visual workflow editor with event synchronization

## Event Flow Architecture

### 1. User Interaction Flow

```mermaid
graph TD
    A[User Input] --> B[Chat Component]
    B --> C[Global Event Bus]
    C --> D[Chat Actor]
    D --> E[WebSocket Service]
    E --> F[Backend AI Service]
    F --> G[Tool Execution]
    G --> H[Canvas State Update]
    H --> I[UI Re-render]
```

### 2. AI Tool Calling Flow

```mermaid
graph TD
    A[AI Analyzes Message] --> B[Determines Tool Need]
    B --> C[Generates Tool Call]
    C --> D[WebSocket Tool Call Event]
    D --> E[Frontend Tool Execution]
    E --> F[Canvas State Update]
    F --> G[Global Event Broadcast]
    G --> H[UI Components Update]
```

## Event Types and Usage

### Canvas Events

```typescript
// Add a new node to the canvas
{
  type: 'AI.CANVAS.NODE.ADD',
  nodeData: {
    type: 'input',
    position: { x: 100, y: 100 },
    data: { label: 'Input Node', config: {} }
  }
}

// Connect two nodes
{
  type: 'AI.CANVAS.EDGE.ADD',
  sourceId: 'node-1',
  targetId: 'node-2'
}

// Update node data
{
  type: 'AI.CANVAS.NODE.UPDATE',
  nodeId: 'node-1',
  data: { label: 'Updated Label' }
}
```

### Chat Events

```typescript
// Send a chat message
{
  type: 'CHAT.MESSAGE.SEND',
  message: 'Add an input node to my workflow'
}

// Tool call execution
{
  type: 'CHAT.TOOL_CALL.EXECUTE',
  toolCall: {
    id: 'call_123',
    type: 'function',
    function: {
      name: 'workflowCanvas',
      arguments: '{"action": "addNode", "type": "input"}'
    }
  }
}
```

## Tool Calling System

### Available Tools

1. **workflowCanvas** - Main tool for canvas manipulation

   - `addNode` - Add new workflow nodes
   - `updateNode` - Modify existing nodes
   - `deleteNode` - Remove nodes
   - `connectNodes` - Create connections between nodes
   - `generateWorkflow` - Create complete workflows

2. **insuranceWorkflow** - Insurance-specific templates
   - `claimsProcessing` - Claims workflow template
   - `underwriting` - Underwriting workflow template
   - `policyManagement` - Policy management template

### Tool Call Examples

```typescript
// Add an OCR node for document processing
const toolCall = {
  action: "addNode",
  type: "ocr",
  position: { x: 200, y: 150 },
  data: {
    label: "Document OCR",
    config: {
      outputFormat: "json",
      languages: ["en"],
    },
  },
};

// Generate a complete claims workflow
const workflowCall = {
  action: "generateWorkflow",
  specification: {
    type: "claimsProcessing",
    steps: ["intake", "ocr", "extraction", "validation", "approval"],
  },
};
```

## Usage Instructions

### 1. Setting Up the Provider

```tsx
import { GlobalStateProvider } from "./lib/state/GlobalStateProvider";

function App() {
  return (
    <GlobalStateProvider
      initialSession={{
        userId: "user-123",
        organizationId: "organization-456",
        workflowId: "workflow-789",
        permissions: ["canvas.edit", "chat.use"],
      }}
    >
      <YourAppComponents />
    </GlobalStateProvider>
  );
}
```

### 2. Using State Hooks

```tsx
import { useCanvasState, useChatState } from "./lib/state/GlobalStateProvider";

function WorkflowEditor() {
  const { nodes, edges, addNode, updateNode } = useCanvasState();
  const { messages, sendMessage, connectionStatus } = useChatState();

  const handleAddNode = () => {
    addNode("transform", { x: 100, y: 100 }, { label: "New Transform" });
  };

  const handleChatMessage = () => {
    sendMessage("Add a validation step after the OCR node");
  };

  return (
    <div>
      <button onClick={handleAddNode}>Add Node</button>
      <button onClick={handleChatMessage}>Send AI Message</button>
      <div>Canvas has {nodes.length} nodes</div>
      <div>Chat status: {connectionStatus}</div>
    </div>
  );
}
```

### 3. Backend Configuration

Ensure the backend service is running with the enhanced WebSocket endpoint:

```bash
# Start the intelligence service
cd services
npm run dev

# The enhanced WebSocket will be available at:
# ws://localhost:4565/intelligence/websocket/enhanced-stream
```

### 4. Testing the Integration

Use the provided `ChatIntegrationTest` component to verify all functionality:

```tsx
import { ChatIntegrationTest } from './components/ChatIntegrationTest';

function TestPage() {
  return (
    <GlobalStateProvider initialSession={{...}}>
      <ChatIntegrationTest />
    </GlobalStateProvider>
  );
}
```

## API Endpoints

### WebSocket Endpoints

1. **Enhanced Stream** - `/intelligence/websocket/enhanced-stream`
   - Supports tool calling
   - Real-time AI responses
   - Canvas manipulation events

### Message Formats

**Outgoing (Frontend → Backend):**

```json
{
  "session_id": "session-123",
  "organization_id": "organization-456",
  "user_id": "user-789",
  "message": "Add an input node to my workflow",
  "conversation_step": "user_input",
  "context": {
    "currentWorkflow": {
      "id": "workflow-123",
      "specification": {...}
    }
  }
}
```

**Incoming (Backend → Frontend):**

```json
{
  "type": "tool_call",
  "content": "Adding input node to workflow...",
  "metadata": {
    "tool": "workflowCanvas",
    "action": "addNode",
    "parameters": {
      "type": "input",
      "position": { "x": 100, "y": 100 }
    }
  }
}
```

## Best Practices

### 1. Event Handling

- Always use the global event bus for state changes
- Prefer specific events over generic ones
- Include necessary metadata in events
- Handle both success and error cases

### 2. Tool Calling

- Validate tool call parameters before execution
- Provide clear user feedback during tool execution
- Handle tool call failures gracefully
- Log tool calls for debugging

### 3. State Management

- Keep state immutable
- Use proper TypeScript types
- Handle async operations properly
- Implement proper cleanup for subscriptions

### 4. Performance

- Debounce frequent events
- Use React.memo for expensive components
- Implement proper WebSocket reconnection
- Cache expensive computations

## Troubleshooting

### Common Issues

1. **WebSocket Connection Failed**

   - Check backend service is running
   - Verify API key is valid
   - Check network connectivity

2. **Tool Calls Not Working**

   - Verify tool definitions match expected format
   - Check tool call validation logic
   - Ensure proper event handling

3. **State Not Updating**
   - Check event types match exactly
   - Verify component is wrapped in provider
   - Check for proper hook usage

### Debug Tools

1. **Chat Integration Test** - Complete testing interface
2. **Browser DevTools** - WebSocket message inspection
3. **xState Inspector** - State machine visualization
4. **Console Logs** - Detailed event logging

## Future Enhancements

1. **Persistence** - Save/load workflow states
2. **Collaboration** - Multi-user real-time editing
3. **Advanced AI** - More sophisticated tool calling
4. **Performance** - Optimize for large workflows
5. **Testing** - Comprehensive test suite

## Production Deployment

### Frontend

- Build optimized React bundle
- Configure WebSocket URLs for production
- Set up proper error boundaries
- Implement analytics and monitoring

### Backend

- Deploy intelligence service with clustering
- Configure proper WebSocket scaling
- Set up monitoring and alerting
- Implement rate limiting and security

This architecture provides a solid foundation for building sophisticated, event-driven applications with AI integration and real-time collaboration capabilities.
