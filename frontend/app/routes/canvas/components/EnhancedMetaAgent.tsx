/**
 * Enhanced Meta Agent with Global State Integration
 * Integrates the meta-agent with the new global xState architecture
 * and updated Encore intelligence services
 */

import React, { useEffect, useState, useCallback } from "react";
import { Sparkles } from "lucide-react";
import clsx from "clsx";

// Global state integration
import {
  useGlobalState,
  useCanvasState,
  useChatState,
} from "../../../lib/state/GlobalStateProvider";

// Enhanced chat components with global state integration
import { EnhancedChatSidebar } from "./EnhancedChatSidebar";
import { useEnhancedIntelligenceStream } from "./hooks/useEnhancedIntelligenceStream";

// Import styles
import "../components/meta-agent/styles/index.css";

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<
  React.PropsWithChildren<{}>,
  ErrorBoundaryState
> {
  constructor(props: React.PropsWithChildren<{}>) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Enhanced Meta Agent error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen flex items-center justify-center bg-gray-50">
          <div className="text-center p-8">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">
              AI Assistant Error
            </h1>
            <p className="text-gray-600 mb-4">
              {this.state.error?.message || "An unexpected error occurred"}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children as React.ReactElement;
  }
}

function LoadingScreen() {
  return (
    <div className="h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center mb-4 mx-auto">
          <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 mb-2">
          Loading AI Assistant
        </h2>
        <p className="text-gray-600">Connecting to intelligence services...</p>
      </div>
    </div>
  );
}

export function EnhancedMetaAgent() {
  // Global state integration
  const { send: globalSend } = useGlobalState();
  const canvasState = useCanvasState();
  const chatState = useChatState();

  // Local UI state
  const [isInitialized, setIsInitialized] = useState(false);

  // Enhanced intelligence stream with Encore service integration
  const {
    messages,
    isConnected,
    isConnecting,
    error,
    sessionId,
    sendMessage: originalSendMessage,
    clearChat,
    currentWorkflow,
  } = useEnhancedIntelligenceStream({
    // These should come from environment variables or config
    organizationId: "00000000-4497-4b69-b09f-2ac2d956dd37",
    userId: "00000000-0000-4000-8000-000000000000",
    apiKey: "oZWvIVXcu-VeACKk73HAtnHlCTwj1V8355ss7jM_omo",
    autoConnect: false,
  });

  useEffect(() => {
    console.debug({ messages });
  }, [messages]);

  // Enhanced send message with canvas context
  const sendMessage = useCallback(
    async (message: string) => {
      // Include current canvas state as context
      const canvasContext = {
        currentWorkflow: currentWorkflow || undefined,
        nodes: canvasState.nodes.map((node) => ({
          id: node.id,
          type: node.type || "default",
          position: node.position,
          data: node.data,
        })),
        edges: canvasState.edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          sourceHandle: edge.sourceHandle || undefined,
          targetHandle: edge.targetHandle || undefined,
        })),
        viewport: canvasState.viewport,
        selectedNodeId:
          canvasState.selectedNodeIds.length > 0
            ? canvasState.selectedNodeIds[0]
            : undefined,
      };

      // Send message with canvas context
      await originalSendMessage(message, canvasContext);
    },
    [originalSendMessage, canvasState, currentWorkflow],
  );

  // Handle chat open/close through global state
  const handleToggleOpen = useCallback(() => {
    if (chatState.isOpen) {
      globalSend({ type: "CHAT.CLOSE" });
    } else {
      globalSend({ type: "CHAT.OPEN" });
    }
  }, [globalSend, chatState.isOpen]);

  // Handle chat clear through global state
  const handleClearChat = useCallback(() => {
    globalSend({ type: "CHAT.CLOSE" });
    clearChat();
  }, [globalSend, clearChat]);

  // Sync local chat state with global chat state
  useEffect(() => {
    if (chatState.isOpen && !isInitialized) {
      setIsInitialized(true);
    }
  }, [chatState.isOpen, isInitialized]);

  // Handle workflow updates from AI
  useEffect(() => {
    if (currentWorkflow) {
      console.log("🎯 Enhanced Meta Agent received workflow:", currentWorkflow);

      // Convert workflow to canvas nodes and send to global state
      // This is where we'd implement the workflow-to-canvas conversion
      // For now, let's log it and potentially trigger a canvas update
      globalSend({
        type: "AI.CANVAS.WORKFLOW.GENERATE",
        specification: currentWorkflow,
      });
    }
  }, [currentWorkflow, globalSend]);

  // Handle initialization
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsInitialized(true);
    }, 500);

    return () => clearTimeout(timer);
  }, []);

  // Show loading screen while initializing
  if (!isInitialized) {
    return (
      <ErrorBoundary>
        <LoadingScreen />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      {chatState.isOpen ? (
        <div className="w-full md:w-[500px] h-64 md:h-[900px] flex-shrink-0 order-2 md:order-1 absolute bottom-7 right-7 rounded-3xl">
          <EnhancedChatSidebar
            messages={messages}
            isConnected={isConnected}
            isConnecting={isConnecting}
            error={error}
            sessionId={sessionId}
            onSendMessage={sendMessage}
            onClearChat={handleClearChat}
            className="h-full agent-window-shadow"
            handleToggleOpen={handleToggleOpen}
            canvasContext={{
              nodeCount: canvasState.nodes.length,
              edgeCount: canvasState.edges.length,
              selectedNodes: canvasState.selectedNodeIds.length,
              currentWorkflow: currentWorkflow?.name || "Untitled Workflow",
            }}
          />
        </div>
      ) : (
        <div
          onClick={handleToggleOpen}
          style={{
            borderRadius: 999,
            background: "linear-gradient(90deg, #3B82F6 0%, #8B5CF6 100%)",
          }}
          className={clsx(
            "agent-window-shadow absolute bottom-5 right-5 cursor-pointer rounded-full",
            "flex items-center justify-center w-14 h-14",
            "hover:scale-105 transition-transform",
          )}
        >
          <Sparkles className="w-6 h-6 text-white" />
        </div>
      )}
    </ErrorBoundary>
  );
}
