import React, { useEffect, useState, useCallback } from "react";
import { ChatSidebar } from "./chat/ChatSidebar";
import { useIntelligenceStream } from "./hooks/useIntelligenceStream";
import { useProgressiveWorkflow } from "./hooks/useProgressiveWorkflow";
import { Sparkles } from "lucide-react";
import "./styles/index.css";
import clsx from "clsx";

// const DEFAULT_CONFIG = {
//   // Don't specify apiUrl - let it use the current host for proxy to work
//   tenantId:
//     process.env.REACT_APP_TENANT_ID || "00000000-2355-4527-9c31-4e5e5c779033",
//   userId:
//     process.env.REACT_APP_USER_ID || "00000000-0000-4000-8000-000000000000",
//   apiKey:
//     process.env.REACT_APP_API_KEY ||
//     "B9_tEyEDfIT59c6AQ1SQrPmtQWKA8CYs-OMaHcOGc9Y",
// };

const DEFAULT_CONFIG = {
  // Don't specify apiUrl - let it use the current host for proxy to work
  tenantId: "00000000-ad77-4eeb-83c9-c76a06be1187",
  organizationId: "00000000-4497-4b69-b09f-2ac2d956dd37",
  userId: "00000000-0000-4000-8000-000000000000",
  apiKey: "oZWvIVXcu-VeACKk73HAtnHlCTwj1V8355ss7jM_omo",
};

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
    console.error("Application error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen flex items-center justify-center bg-gray-50">
          <div className="text-center p-8">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">
              Something went wrong
            </h1>
            <p className="text-gray-600 mb-4">
              {this.state.error?.message || "An unexpected error occurred"}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-primary-vibrant text-white rounded-lg hover:bg-primary-dark transition-colors"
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
        <div className="w-16 h-16 bg-gradient-to-br from-primary-vibrant to-primary-dark rounded-xl flex items-center justify-center mb-4 mx-auto">
          <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 mb-2">
          Loading Workflow Intelligence
        </h2>
        <p className="text-gray-600">Connecting to AI assistant...</p>
      </div>
    </div>
  );
}

function MetaAgent() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const handleToggleOpen = () => {
    setIsOpen((prev) => !prev);
  };

  const {
    messages,
    isConnected,
    isConnecting,
    error,
    sessionId,
    sendMessage: originalSendMessage,
    clearChat,
    currentWorkflow,
    onWorkflowChunk,
  } = useIntelligenceStream({
    ...DEFAULT_CONFIG,
    autoConnect: false, // Don't auto-connect, connection happens on message send
  });

  // Progressive workflow management
  const {
    phase: workflowPhase,
    progress: workflowProgress,
    canRender: hasProgressiveWorkflow,
    getDisplayableWorkflow,
    processChunk,
    reset: resetProgressiveWorkflow,
  } = useProgressiveWorkflow();

  // Wrap sendMessage to reset progressive workflow
  const sendMessage = useCallback(
    async (message: string) => {
      resetProgressiveWorkflow(); // Reset progressive workflow state for new message
      await originalSendMessage(message);
    },
    [originalSendMessage, resetProgressiveWorkflow],
  );

  // Use progressive workflow when available (for updates), otherwise use current workflow (for complete replacements)
  const displayWorkflow = hasProgressiveWorkflow
    ? getDisplayableWorkflow()
    : currentWorkflow;

  // Debug logging
  useEffect(() => {
    if (hasProgressiveWorkflow) {
      console.log(
        "🎯 Progressive workflow active, phase:",
        workflowPhase,
        "progress:",
        workflowProgress,
      );
    }
    if (displayWorkflow) {
      console.log(
        "📈 Display workflow:",
        displayWorkflow.name,
        "states:",
        displayWorkflow.states?.length,
      );
      console.log({ displayWorkflow });
    }
  }, [
    hasProgressiveWorkflow,
    workflowPhase,
    workflowProgress,
    displayWorkflow,
  ]);

  // Connect workflow chunk handler
  useEffect(() => {
    const unsubscribe = onWorkflowChunk((chunk) => {
      console.log("📊 App received workflow chunk:", chunk);
      processChunk(chunk);
    });
    return unsubscribe;
  }, [onWorkflowChunk, processChunk]);

  // Handle initialization
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsInitialized(true);
    }, 500); // Minimum loading time for better UX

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
      {isOpen ? (
        <div className="w-full md:w-[500px] h-64 md:h-[900px] flex-shrink-0 order-2 md:order-1 absolute bottom-7 right-7 rounded-3xl">
          <ChatSidebar
            messages={messages}
            isConnected={isConnected}
            isConnecting={isConnecting}
            error={error}
            sessionId={sessionId}
            onSendMessage={sendMessage}
            onClearChat={clearChat}
            className="h-full agent-window-shadow"
            handleToggleOpen={handleToggleOpen}
          />
        </div>
      ) : (
        <div
          onClick={handleToggleOpen}
          style={{
            borderRadius: 999,
            background: "linear-gradient(90deg, #A424FC 0%, #667EEA 100%)",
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

export default MetaAgent;
