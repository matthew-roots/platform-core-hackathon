import { useCallback } from "react";
import { clsx } from "clsx";
import {
  MessageCircle,
  Trash2,
  Wifi,
  WifiOff,
  AlertCircle,
  Minus,
} from "lucide-react";
import { MessageList } from "./MessageList";
import { MessageInput } from "./MessageInput";
import { IntelligenceMessage } from "../lib/intelligence-stream-client";

interface ChatSidebarProps {
  messages: IntelligenceMessage[];
  isConnected: boolean;
  isConnecting: boolean;
  error: Error | null;
  sessionId: string;
  onSendMessage: (message: string) => Promise<void>;
  onClearChat: () => void;
  className?: string;
  handleToggleOpen: () => void;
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
      <div className="flex items-center space-x-2 px-3 py-1 bg-yellow-50 text-yellow-700 text-xs rounded">
        <div className="w-3 h-3 border border-yellow-400 border-t-transparent rounded-full animate-spin" />
        <span>Connecting...</span>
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
        <WifiOff className="w-3 h-3" />
      )}
      <span>{isConnected ? "Connected" : "Disconnected"}</span>
    </div>
  );
}

function SessionInfo({ sessionId }: { sessionId: string }) {
  const shortSessionId = sessionId.split("_").pop()?.substr(0, 8) || "unknown";

  return <div className="text-xs text-gray-500">Session: {shortSessionId}</div>;
}

export function ChatSidebar({
  messages,
  isConnected,
  isConnecting,
  error,
  sessionId,
  onSendMessage,
  onClearChat,
  className,
  handleToggleOpen,
}: ChatSidebarProps) {
  const handleClearChat = useCallback(() => {
    if (window.confirm("Are you sure you want to clear all messages?")) {
      onClearChat();
    }
  }, [onClearChat]);

  const hasMessages = messages.length > 0;
  const canInteract = true; // Always allow interaction since connection happens on send

  return (
    <div
      data-testid="chat-sidebar"
      className={clsx(
        "flex flex-col h-full bg-white rounded-3xl border-1 border-[#2126271F]",
        className,
      )}
    >
      {/* Header */}
      <div className="flex-shrink-0 p-4 border-b border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <MessageCircle className="w-5 h-5 text-primary-vibrant" />
            <h2 className="text-lg font-semibold text-gray-900">
              AI Assistant
            </h2>
          </div>
          <div className="flex items-baseline justify-end">
            <div
              onClick={handleToggleOpen}
              className={clsx(
                "h-[24px] w-[24px] cursor-pointer relative rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                "transition-colors duration-200",
                "disabled:opacity-50 disabled:cursor-not-allowed",
              )}
              title="Minimize window"
            >
              <Minus className="absolute left-0 right-0 -bottom-1" />
            </div>

            {hasMessages && (
              <button
                data-testid="clear-chat"
                onClick={handleClearChat}
                disabled={!canInteract}
                className={clsx(
                  "p-1 rounded cursor-pointer text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                  "transition-colors duration-200",
                  "disabled:opacity-50 disabled:cursor-not-allowed",
                )}
                title="Clear chat"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <ConnectionStatus
            isConnected={isConnected}
            isConnecting={isConnecting}
            error={error}
          />
          <SessionInfo sessionId={sessionId} />
        </div>
      </div>

      {/* Messages */}
      <MessageList
        messages={messages}
        isLoading={isConnecting}
        onSend={onSendMessage}
        className="flex-1"
      />

      {/* Error Display */}
      {error && (
        <div
          data-testid="connection-error"
          className="flex-shrink-0 p-4 bg-red-50 border-t border-red-200"
        >
          <div className="flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-red-500 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-800">
                Connection Error
              </p>
              <p className="text-xs text-red-600 mt-1">{error.message}</p>
            </div>
          </div>
        </div>
      )}

      {/* Input */}
      <MessageInput
        onSend={onSendMessage}
        isLoading={isConnecting}
        disabled={!canInteract}
        placeholder={"Ask me to create a workflow..."}
        className="flex-shrink-0"
      />
    </div>
  );
}

export default ChatSidebar;
