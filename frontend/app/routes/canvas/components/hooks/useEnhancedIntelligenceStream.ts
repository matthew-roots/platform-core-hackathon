/**
 * Enhanced Intelligence Stream Hook
 * Integrates with Encore intelligence services and global state
 * Uses the existing IntelligenceStreamClient infrastructure
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { IntelligenceMessage, WorkflowSpecification, CanvasContext } from '../meta-agent/lib/types';
import { IntelligenceStreamClient } from '../meta-agent/lib/intelligence-stream-client';

export interface UseEnhancedIntelligenceStreamOptions {
  organizationId: string;
  userId: string;
  apiKey: string;
  autoConnect?: boolean;
}

interface UseEnhancedIntelligenceStreamReturn {
  messages: IntelligenceMessage[];
  isConnected: boolean;
  isConnecting: boolean;
  error: Error | null;
  sessionId: string;
  sendMessage: (content: string, canvasContext?: CanvasContext) => Promise<void>;
  clearChat: () => void;
  currentWorkflow: WorkflowSpecification | null;
}

/**
 * Enhanced hook that uses Encore intelligence services via HTTP API
 * instead of direct WebSocket connection
 */
export function useEnhancedIntelligenceStream(
  options: UseEnhancedIntelligenceStreamOptions
): UseEnhancedIntelligenceStreamReturn {
  const [messages, setMessages] = useState<IntelligenceMessage[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [currentWorkflow, setCurrentWorkflow] = useState<WorkflowSpecification | null>(null);

  const sessionId = useRef(`session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);

  const generateMessageId = () => `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  const sendMessage = useCallback(
    async (content: string, canvasContext?: CanvasContext) => {
      if (isConnecting) return;

      try {
        setIsConnecting(true);
        setError(null);

        // Create WebSocket client
        const client = new IntelligenceStreamClient({
          organizationId: options.organizationId,
          userId: options.userId,
          apiKey: options.apiKey,
          sessionId: sessionId.current,
        });

        // Set up message handler BEFORE sending message to avoid race conditions
        const unsubscribe = client.onMessage((message) => {
          console.log('Message received in hook:', message);
          setMessages(prev => {
            const existingIndex = prev.findIndex(m => m.id === message.id);
            if (existingIndex >= 0) {
              const updated = [...prev];
              updated[existingIndex] = message;
              return updated;
            } else {
              return [...prev, message];
            }
          });
        });

        // Set up workflow handler
        const unsubscribeWorkflow = client.onWorkflow((workflow) => {
          setCurrentWorkflow(workflow);
          console.log('🎯 Workflow generated:', workflow);
        });

        // Set up connection handler to manage state
        const unsubscribeConnection = client.onConnectionChange((connected) => {
          setIsConnected(connected);
          if (!connected) {
            setIsConnecting(false);
          }
        });

        // Send message using WebSocket - this will trigger connection and user message creation
        client.sendMessage(content, 'refinement', undefined, canvasContext);

        // Clean up when connection closes (the client handles the connection lifecycle)
        // We'll clean up handlers when the message is complete
        const cleanup = () => {
          unsubscribe();
          unsubscribeWorkflow();
          unsubscribeConnection();
        };

        // Set up error handling
        const unsubscribeError = client.onError((error) => {
          setError(error);
          setIsConnecting(false);
          setIsConnected(false);
          cleanup();
        });

        // Don't return cleanup function - let the connection handle its own lifecycle



      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error occurred');
        setError(error);
        console.error('Enhanced intelligence stream error:', error);

        // Add error message
        const errorMessage: IntelligenceMessage = {
          id: generateMessageId(),
          content: `Error: ${error.message}`,
          role: 'assistant',
          timestamp: new Date(),
          isStreamComplete: true,
        };

        setMessages(prev => [...prev, errorMessage]);
        setIsConnecting(false);
        setIsConnected(false);
      }
    },
    [options, isConnecting]
  );

  const clearChat = useCallback(() => {
    setMessages([]);
    setCurrentWorkflow(null);
    setError(null);
  }, []);

  // Cleanup on unmount (no longer needed since we use WebSocket)
  useEffect(() => {
    return () => {
      // Cleanup handled by WebSocket client
    };
  }, []);

  return {
    messages,
    isConnected,
    isConnecting,
    error,
    sessionId: sessionId.current,
    sendMessage,
    clearChat,
    currentWorkflow,
  };
}
