/**
 * Enhanced Chat Sidebar with Global State Integration
 */

import { useCallback } from "react";
import { clsx } from "clsx";
import {
  MessageCircle,
  Trash2,
  Wifi,
  AlertCircle,
  Minus,
  Activity,
} from "lucide-react";
import { MessageList } from "./meta-agent/chat/MessageList";
import { MessageInput } from "./meta-agent/chat/MessageInput";
import { IntelligenceMessage } from "./meta-agent/lib/types";

interface CanvasContextInfo {
  nodeCount: number;
  edgeCount: number;
  selectedNodes: number;
  currentWorkflow: string;
}

interface EnhancedChatSidebarProps {
  messages: IntelligenceMessage[];
  isConnected: boolean;
  isConnecting: boolean;
  error: Error | null;
  sessionId: string;
  onSendMessage: (message: string) => Promise<void>;
  onClearChat: () => void;
  className?: string;
  handleToggleOpen: () => void;
  canvasContext: CanvasContextInfo;
}

function ConnectionStatus({
  isConnected,
  isConnecting,
  error,
}: {
  isConnected: boolean;
  isConnecting: boolean;
  error: Error | null;
}) {
  if (error) {
    return (
      <div className="flex items-center space-x-2 px-3 py-1 bg-red-50 text-red-700 text-xs rounded">
        <AlertCircle className="w-3 h-3" />
        <span>Connection error</span>
      </div>
    );
  }

  if (isConnecting) {
    return (
      <div className="flex items-center space-x-2 px-3 py-1 bg-blue-50 text-blue-700 text-xs rounded">
        <div className="w-3 h-3 border border-blue-400 border-t-transparent rounded-full animate-spin" />
        <span>Processing...</span>
      </div>
    );
  }

  return (
    <div
      className={clsx(
        "flex items-center space-x-2 px-3 py-1 text-xs rounded",
        isConnected ? "bg-green-50 text-green-700" : "bg-gray-50 text-gray-700",
      )}
    >
      {isConnected ? (
        <Wifi className="w-3 h-3" />
      ) : (
        <Activity className="w-3 h-3" />
      )}
      <span>{isConnected ? "Connected" : "Ready"}</span>
    </div>
  );
}

function SessionInfo({ sessionId }: { sessionId: string }) {
  const shortSessionId = sessionId.split("_").pop()?.substr(0, 8) || "unknown";
  return <div className="text-xs text-gray-500">Session: {shortSessionId}</div>;
}

function CanvasContextDisplay({
  canvasContext,
}: {
  canvasContext: CanvasContextInfo;
}) {
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
      <div className="flex items-center space-x-2 mb-2">
        <Activity className="w-4 h-4 text-blue-600" />
        <span className="text-sm font-medium text-blue-900">
          Canvas Context
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-blue-700">
        <div>
          <span className="font-medium">Workflow:</span>
          <div className="truncate">{canvasContext.currentWorkflow}</div>
        </div>
        <div>
          <span className="font-medium">Nodes:</span> {canvasContext.nodeCount}
        </div>
        <div>
          <span className="font-medium">Connections:</span>{" "}
          {canvasContext.edgeCount}
        </div>
        <div>
          <span className="font-medium">Selected:</span>{" "}
          {canvasContext.selectedNodes}
        </div>
      </div>
    </div>
  );
}

export function EnhancedChatSidebar({
  messages,
  isConnected,
  isConnecting,
  error,
  sessionId,
  onSendMessage,
  onClearChat,
  className,
  handleToggleOpen,
  canvasContext,
}: EnhancedChatSidebarProps) {
  const handleClearChat = useCallback(() => {
    if (window.confirm("Are you sure you want to clear all messages?")) {
      onClearChat();
    }
  }, [onClearChat]);

  const hasMessages = messages.length > 0;

  return (
    <div
      data-testid="enhanced-chat-sidebar"
      className={clsx(
        "bg-white border border-gray-200 rounded-3xl shadow-lg flex flex-col overflow-hidden",
        className,
      )}
    >
      {/* Header */}
      <div className="flex-shrink-0 p-4 border-b border-gray-100">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center">
              <MessageCircle className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm">
                AI Workflow Assistant
              </h3>
              <p className="text-xs text-gray-500">
                Enhanced with canvas integration
              </p>
            </div>
          </div>
          <button
            onClick={handleToggleOpen}
            className="p-1 hover:bg-gray-100 rounded-full transition-colors"
            title="Minimize"
          >
            <Minus className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {/* Status and Actions Bar */}
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <ConnectionStatus
              isConnected={isConnected}
              isConnecting={isConnecting}
              error={error}
            />
            <SessionInfo sessionId={sessionId} />
          </div>
          {hasMessages && (
            <button
              onClick={handleClearChat}
              className="flex items-center space-x-1 px-2 py-1 text-red-600 hover:bg-red-50 rounded transition-colors"
              title="Clear chat"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Canvas Context Info */}
      <div className="flex-shrink-0 p-4">
        <CanvasContextDisplay canvasContext={canvasContext} />
      </div>

      {/* Messages */}
      <div className="flex-1 min-h-0">
        <MessageList
          messages={messages}
          className="h-full"
          onSend={onSendMessage}
        />
      </div>

      {/* Input */}
      <div className="flex-shrink-0 p-4 border-t border-gray-100">
        <MessageInput
          onSend={onSendMessage}
          disabled={isConnecting}
          isLoading={isConnecting}
          placeholder={
            isConnecting
              ? "Processing..."
              : "Ask me to help with your workflow..."
          }
        />
      </div>

      {/* Error Display */}
      {error && (
        <div className="flex-shrink-0 p-4 bg-red-50 border-t border-red-100">
          <div className="flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-red-700">
              <div className="font-medium">Connection Error</div>
              <div className="text-xs mt-1 opacity-80">{error.message}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
