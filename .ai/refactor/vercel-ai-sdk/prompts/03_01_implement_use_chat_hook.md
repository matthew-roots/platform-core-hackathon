# PROMPT 03_01: Implement useChat Hook Integration

**Agent**: llm-implementation-expert  
**Phase**: 3 - Frontend Migration (Parallel)  
**Priority**: High  

## Objective
Implement chat functionality using Vercel AI SDK's useChat hook with comprehensive UI functionality and state management.

## Context
The frontend will use Vercel AI SDK's React hooks for a clean, modern implementation supporting streaming, tool calls, and workflow visualization.

## Instructions

### 1. Create Custom useChat Implementation
Create `frontend/app/lib/hooks/useAIChat.ts`:

```typescript
import { useChat as useVercelChat, type UseChatOptions, type Message } from 'ai/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useOrganization } from '@/hooks/useOrganization';
import { toast } from '@/components/ui/toast';

interface UseAIChatOptions extends Partial<UseChatOptions> {
  sessionId?: string;
  onWorkflowChunk?: (chunk: any) => void;
  onToolCall?: (toolCall: any) => void;
  enableStreaming?: boolean;
  autoRetry?: boolean;
}

export function useAIChat(options: UseAIChatOptions = {}) {
  const { apiKey, token } = useAuth();
  const { organizationId } = useOrganization();
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'connecting' | 'disconnected'>('disconnected');
  const [isProcessing, setIsProcessing] = useState(false);
  const retryCount = useRef(0);
  const maxRetries = 3;
  
  // Configure base options
  const chatOptions: UseChatOptions = {
    api: options.api || '/intelligence/chat',
    headers: {
      'Authorization': `Bearer ${token || apiKey}`,
      'X-Organization-ID': organizationId,
      'X-Session-ID': options.sessionId || 'default'
    },
    body: {
      organizationId,
      sessionId: options.sessionId
    },
    streamProtocol: 'data',
    ...options,
    
    // Handle connection lifecycle
    onResponse: (response) => {
      setConnectionStatus('connected');
      retryCount.current = 0;
      options.onResponse?.(response);
    },
    
    // Handle errors with retry
    onError: (error) => {
      console.error('AI Chat Error:', error);
      setConnectionStatus('disconnected');
      
      if (options.autoRetry && retryCount.current < maxRetries) {
        retryCount.current++;
        setTimeout(() => {
          reload();
        }, Math.min(1000 * Math.pow(2, retryCount.current), 10000));
        
        toast({
          title: 'Connection Error',
          description: `Retrying... (${retryCount.current}/${maxRetries})`,
          variant: 'warning'
        });
      } else {
        toast({
          title: 'Error',
          description: error.message || 'Failed to connect to AI service',
          variant: 'error'
        });
      }
      
      options.onError?.(error);
    },
    
    // Handle streaming chunks
    onChunk: (chunk) => {
      // Parse custom chunk types
      if (chunk.data) {
        try {
          const data = JSON.parse(chunk.data);
          
          if (data.type === 'workflow_chunk') {
            options.onWorkflowChunk?.(data);
          } else if (data.type === 'tool_call') {
            options.onToolCall?.(data);
          }
        } catch (e) {
          // Regular text chunk
        }
      }
      
      options.onChunk?.(chunk);
    }
  };
  
  // Use Vercel's useChat hook
  const {
    messages,
    input,
    setInput,
    append,
    reload,
    stop,
    isLoading,
    error,
    setMessages,
    ...rest
  } = useVercelChat(chatOptions);
  
  // Enhanced append with preprocessing
  const sendMessage = useCallback(async (content: string, options?: any) => {
    setConnectionStatus('connecting');
    setIsProcessing(true);
    
    try {
      // Preprocess message if needed
      const processedContent = preprocessMessage(content);
      
      await append({
        role: 'user',
        content: processedContent,
        ...options
      });
    } finally {
      setIsProcessing(false);
    }
  }, [append]);
  
  // Clear conversation
  const clearMessages = useCallback(() => {
    setMessages([]);
    localStorage.removeItem(`chat-${options.sessionId}`);
  }, [setMessages, options.sessionId]);
  
  // Export conversation
  const exportConversation = useCallback(() => {
    const data = {
      messages,
      sessionId: options.sessionId,
      timestamp: new Date().toISOString(),
      organizationId
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { 
      type: 'application/json' 
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conversation-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [messages, options.sessionId, organizationId]);
  
  // Import conversation
  const importConversation = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        setMessages(data.messages || []);
        toast({
          title: 'Success',
          description: 'Conversation imported successfully',
          variant: 'success'
        });
      } catch (error) {
        toast({
          title: 'Error',
          description: 'Failed to import conversation',
          variant: 'error'
        });
      }
    };
    reader.readAsText(file);
  }, [setMessages]);
  
  // Auto-reconnect on mount
  useEffect(() => {
    if (options.autoRetry && connectionStatus === 'disconnected') {
      setConnectionStatus('connecting');
      // Trigger initial connection
      reload();
    }
  }, []);
  
  // Persist messages to localStorage
  useEffect(() => {
    if (messages.length > 0 && options.sessionId) {
      localStorage.setItem(
        `chat-${options.sessionId}`,
        JSON.stringify(messages)
      );
    }
  }, [messages, options.sessionId]);
  
  // Load persisted messages on mount
  useEffect(() => {
    if (options.sessionId) {
      const saved = localStorage.getItem(`chat-${options.sessionId}`);
      if (saved) {
        try {
          const savedMessages = JSON.parse(saved);
          setMessages(savedMessages);
        } catch (e) {
          console.error('Failed to load saved messages:', e);
        }
      }
    }
  }, [options.sessionId]);
  
  return {
    // Standard useChat returns
    messages,
    input,
    setInput,
    append: sendMessage,
    reload,
    stop,
    isLoading: isLoading || isProcessing,
    error,
    setMessages,
    ...rest,
    
    // Enhanced features
    connectionStatus,
    clearMessages,
    exportConversation,
    importConversation,
    isProcessing,
    retryCount: retryCount.current
  };
}

// Helper function
function preprocessMessage(content: string): string {
  // Add any message preprocessing logic
  return content.trim();
}
```

### 2. Update Chat Component
Update `frontend/app/routes/canvas/components/meta-agent/chat/Chat.tsx`:

```typescript
import { useAIChat } from '@/lib/hooks/useAIChat';
import { MessageList } from './MessageList';
import { MessageInput } from './MessageInput';
import { ChatHeader } from './ChatHeader';
import { useCanvas } from '@/hooks/useCanvas';
import { useEffect, useRef } from 'react';

export function Chat() {
  const { sessionId } = useCanvas();
  const workflowVisualizerRef = useRef<any>();
  
  const {
    messages,
    input,
    setInput,
    append,
    reload,
    stop,
    isLoading,
    connectionStatus,
    clearMessages,
    exportConversation
  } = useAIChat({
    sessionId,
    enableStreaming: true,
    autoRetry: true,
    
    // Handle workflow chunks
    onWorkflowChunk: (chunk) => {
      console.log('Workflow chunk received:', chunk);
      workflowVisualizerRef.current?.updateWorkflow(chunk);
      
      // Dispatch event for canvas
      window.dispatchEvent(new CustomEvent('workflow:chunk', {
        detail: chunk
      }));
    },
    
    // Handle tool calls
    onToolCall: (toolCall) => {
      console.log('Tool call:', toolCall);
      
      if (toolCall.toolName === 'canvasAction') {
        window.dispatchEvent(new CustomEvent('canvas:action', {
          detail: toolCall.args
        }));
      }
    },
    
    // Custom body data
    body: {
      context: {
        canvasState: getCanvasState(),
        workflowId: getCurrentWorkflowId()
      }
    }
  });
  
  // Handle canvas events
  useEffect(() => {
    const handleCanvasEvent = (event: CustomEvent) => {
      // Add canvas context to messages
      append({
        role: 'system',
        content: `Canvas event: ${JSON.stringify(event.detail)}`
      });
    };
    
    window.addEventListener('canvas:event', handleCanvasEvent);
    return () => window.removeEventListener('canvas:event', handleCanvasEvent);
  }, [append]);
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    
    await append({
      role: 'user',
      content: input
    });
    
    setInput('');
  };
  
  return (
    <div className="flex flex-col h-full bg-background">
      <ChatHeader
        connectionStatus={connectionStatus}
        onClear={clearMessages}
        onExport={exportConversation}
        sessionId={sessionId}
      />
      
      <MessageList
        messages={messages}
        isLoading={isLoading}
        onReload={reload}
      />
      
      <MessageInput
        input={input}
        setInput={setInput}
        onSubmit={handleSubmit}
        onStop={stop}
        isLoading={isLoading}
        disabled={connectionStatus !== 'connected'}
      />
      
      {/* Hidden workflow visualizer */}
      <div className="hidden">
        <WorkflowVisualizer ref={workflowVisualizerRef} />
      </div>
    </div>
  );
}
```

### 3. Create Message Components
Update `frontend/app/routes/canvas/components/meta-agent/chat/MessageList.tsx`:

```typescript
import { type Message } from 'ai/react';
import { useEffect, useRef } from 'react';
import { MessageItem } from './MessageItem';
import { ScrollArea } from '@/components/ui/scroll-area';

interface MessageListProps {
  messages: Message[];
  isLoading: boolean;
  onReload?: () => void;
}

export function MessageList({ messages, isLoading, onReload }: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  
  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);
  
  if (messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground">
        <div className="text-center space-y-4">
          <p>Start a conversation to begin</p>
          <div className="flex gap-2 flex-wrap justify-center">
            <SuggestedPrompt text="Create a claims processing workflow" />
            <SuggestedPrompt text="Help me automate invoice extraction" />
            <SuggestedPrompt text="Build a customer onboarding flow" />
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <ScrollArea ref={scrollRef} className="flex-1 p-4">
      <div className="space-y-4">
        {messages.map((message, index) => (
          <MessageItem
            key={message.id || index}
            message={message}
            isLast={index === messages.length - 1}
            isLoading={isLoading && index === messages.length - 1}
          />
        ))}
        
        {isLoading && (
          <div className="flex gap-2 animate-pulse">
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce" />
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce delay-100" />
            <div className="w-2 h-2 bg-primary rounded-full animate-bounce delay-200" />
          </div>
        )}
      </div>
    </ScrollArea>
  );
}

function SuggestedPrompt({ text, onClick }: { text: string; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-1.5 text-sm bg-secondary hover:bg-secondary/80 rounded-lg transition-colors"
    >
      {text}
    </button>
  );
}
```

### 4. Create Connection Status Component
Create `frontend/app/routes/canvas/components/meta-agent/chat/ConnectionStatus.tsx`:

```typescript
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface ConnectionStatusProps {
  status: 'connected' | 'connecting' | 'disconnected';
  retryCount?: number;
}

export function ConnectionStatus({ status, retryCount = 0 }: ConnectionStatusProps) {
  const [showStatus, setShowStatus] = useState(false);
  
  useEffect(() => {
    if (status !== 'connected') {
      setShowStatus(true);
    } else {
      // Hide after 2 seconds when connected
      const timer = setTimeout(() => setShowStatus(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [status]);
  
  if (!showStatus && status === 'connected') return null;
  
  return (
    <div className={cn(
      'flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-all',
      {
        'bg-green-100 text-green-700': status === 'connected',
        'bg-yellow-100 text-yellow-700': status === 'connecting',
        'bg-red-100 text-red-700': status === 'disconnected'
      }
    )}>
      <div className={cn(
        'w-2 h-2 rounded-full',
        {
          'bg-green-500': status === 'connected',
          'bg-yellow-500 animate-pulse': status === 'connecting',
          'bg-red-500': status === 'disconnected'
        }
      )} />
      
      <span>
        {status === 'connected' && 'Connected'}
        {status === 'connecting' && `Connecting${retryCount > 0 ? ` (Retry ${retryCount})` : ''}`}
        {status === 'disconnected' && 'Disconnected'}
      </span>
    </div>
  );
}
```

## Success Criteria
- [ ] Chat functionality fully migrated
- [ ] Streaming works smoothly
- [ ] Tool calls handled correctly
- [ ] Workflow chunks processed
- [ ] Connection status displayed
- [ ] Auto-reconnection works
- [ ] Messages persisted locally
- [ ] Export/import functional

## Testing
```typescript
// Test hook usage
const TestComponent = () => {
  const chat = useAIChat({
    sessionId: 'test-session',
    autoRetry: true
  });
  
  // Verify all properties available
  expect(chat.messages).toBeDefined();
  expect(chat.connectionStatus).toBeDefined();
  expect(typeof chat.append).toBe('function');
};

// Test streaming
const { result } = renderHook(() => useAIChat());
await act(async () => {
  await result.current.append({
    role: 'user',
    content: 'Test message'
  });
});
expect(result.current.messages.length).toBeGreaterThan(0);
```

## Notes
- Monitor bundle size impact
- Ensure proper cleanup on unmount
- Test with various network conditions
- Add analytics for usage metrics
- Consider implementing offline support