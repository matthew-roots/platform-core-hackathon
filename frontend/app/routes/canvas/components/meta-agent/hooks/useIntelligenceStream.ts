import { useState, useEffect, useCallback, useRef } from 'react';
import { IntelligenceStreamClient, IntelligenceMessage, WorkflowSpecification } from '../lib/intelligence-stream-client';

interface UseIntelligenceStreamOptions {
  apiUrl?: string;
  tenantId: string;
  userId: string;
  apiKey: string;
  autoConnect?: boolean;
}

interface UseIntelligenceStreamReturn {
  messages: IntelligenceMessage[];
  workflows: WorkflowSpecification[];
  isConnected: boolean;
  isConnecting: boolean;
  error: Error | null;
  sessionId: string;
  sendMessage: (content: string) => Promise<void>;
  clearChat: () => void;
  connect: () => Promise<void>;
  disconnect: () => void;
  currentWorkflow: WorkflowSpecification | null;
  onWorkflowChunk: (handler: (chunk: any) => void) => () => void;
}

const defaultMessage: IntelligenceMessage = {
  id: 'default',
  role: 'assistant',
  content: 'What do you need help with?',
  isStreamComplete: true,
  timestamp: new Date()
};

export function useIntelligenceStream(options: UseIntelligenceStreamOptions): UseIntelligenceStreamReturn {
  const [messages, setMessages] = useState<IntelligenceMessage[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowSpecification[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const clientRef = useRef<IntelligenceStreamClient | null>(null);
  const messagesRef = useRef<IntelligenceMessage[]>([]);
  const workflowsRef = useRef<WorkflowSpecification[]>([]);
  const messageIdMap = useRef<Map<string, boolean>>(new Map());

  // Keep refs in sync with state
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    workflowsRef.current = workflows;
  }, [workflows]);

  // Initialize client and event handlers
  useEffect(() => {
    console.log('🔄 Setting up IntelligenceStreamClient...');

    // Cleanup any existing client
    if (clientRef.current) {
      clientRef.current.disconnect();
    }

    const clientOptions = {
      ...options,
      tenantId: options.tenantId,
      userId: options.userId,
      apiKey: options.apiKey
    };

    clientRef.current = new IntelligenceStreamClient(clientOptions);

    // Set up event handlers
    const unsubscribeMessage = clientRef.current.onMessage((message) => {
      console.log('📨 Message received in hook:', {
        id: message.id,
        role: message.role,
        contentLength: message.content.length,
        isStreamComplete: message.isStreamComplete
      });

      setMessages(prev => {
        console.log('🔄 Updating messages state, current count:', prev.length);

        // Update existing streaming message or add new one
        const existingIndex = prev.findIndex(m =>
          m.role === 'assistant' && !m.isStreamComplete
        );

        if (message.role === 'assistant' && !message.isStreamComplete && existingIndex !== -1) {
          // Update existing streaming message
          const updated = [...prev];
          updated[existingIndex] = message;
          console.log('📝 Updated existing streaming message at index:', existingIndex);
          return updated;
        } else if (message.isStreamComplete && existingIndex !== -1) {
          // Finalize streaming message
          const updated = [...prev];
          updated[existingIndex] = message;
          console.log('✅ Finalized streaming message at index:', existingIndex);
          return updated;
        } else {
          // Add new message
          const updated = [...prev, message];
          console.log('➕ Added new message, total count:', updated.length);
          return updated;
        }
      });
    });

    const unsubscribeWorkflow = clientRef.current.onWorkflow((workflow) => {
      console.log('📋 Workflow received in hook:', workflow.name);
      setWorkflows(prev => [...prev, workflow]);
    });

    const unsubscribeError = clientRef.current.onError((error) => {
      console.log('❌ Error received in hook:', error.message);
      setError(error);
      setIsConnecting(false);
    });

    const unsubscribeConnection = clientRef.current.onConnectionChange((connected) => {
      console.log('🔌 Connection state changed:', connected);
      setIsConnected(connected);
      setIsConnecting(false);
      if (connected) {
        setError(null);
      }
    });

    // Cleanup function
    return () => {
      console.log('🧹 Cleaning up IntelligenceStreamClient handlers');
      unsubscribeMessage();
      unsubscribeWorkflow();
      unsubscribeError();
      unsubscribeConnection();
      clientRef.current?.disconnect();
    };
  }, [options.tenantId, options.userId, options.apiKey]);

  const connect = useCallback(async () => {
    // WebSocket connection is established when sending a message
    setIsConnected(true);
  }, []);

  const disconnect = useCallback(() => {
    if (clientRef.current) {
      clientRef.current.disconnect();
      setIsConnected(false);
      setIsConnecting(false);
    }
  }, []);

  // Define currentWorkflow before using it
  const currentWorkflow = workflows.length > 0 ? workflows[workflows.length - 1] : null;

  const sendMessage = useCallback(async (content: string) => {
    if (!clientRef.current) {
      throw new Error('Client not initialized');
    }

    try {
      const conversationStep = messages.length === 0 ? 'initial' : 'refinement';
      const workflowId = currentWorkflow?.id;
      clientRef.current.sendMessage(content, conversationStep, workflowId);
    } catch (error) {
      setError(error instanceof Error ? error : new Error('Failed to send message'));
      throw error;
    }
  }, [messages.length, currentWorkflow]);

  const clearChat = useCallback(() => {
    if (!clientRef.current) return;

    try {
      clientRef.current.clearChat();
      setMessages([]);
      setWorkflows([]);
      messageIdMap.current.clear();
    } catch (error) {
      setError(error instanceof Error ? error : new Error('Failed to clear chat'));
    }
  }, []);

  const onWorkflowChunk = useCallback((handler: (chunk: any) => void) => {
    if (!clientRef.current) {
      console.warn('Client not initialized for workflow chunk handler');
      return () => { };
    }
    return clientRef.current.onWorkflowChunk(handler);
  }, []);

  return {
    messages,
    workflows,
    isConnected,
    isConnecting,
    error,
    sessionId: clientRef.current?.sessionId || '',
    sendMessage,
    clearChat,
    connect,
    disconnect,
    currentWorkflow,
    onWorkflowChunk,
  };
}
