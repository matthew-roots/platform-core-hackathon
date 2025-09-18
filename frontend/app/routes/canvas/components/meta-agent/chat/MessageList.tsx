import { useEffect, useRef, useCallback } from "react";
import { clsx } from "clsx";
import { User, Bot, Loader2 } from "lucide-react";
import { IntelligenceMessage } from "../lib/intelligence-stream-client";
import MarkdownViewer from "@/components/base/markdown-viewer";

interface MessageListProps {
  messages: IntelligenceMessage[];
  isLoading?: boolean;
  className?: string;
  onSend: (message: string) => Promise<void>;
}

interface MessageItemProps {
  message: IntelligenceMessage;
  isLatest?: boolean;
}

function MessageItem({ message, isLatest }: MessageItemProps) {
  const isUser = message.role === "user";
  const isStreaming = !message.isStreamComplete && isLatest;

  return (
    <div
      data-testid={
        message.isStreamComplete ? "message-complete" : "message-streaming"
      }
      className={clsx(
        "flex space-x-3 py-2 px-3",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      {!isUser && (
        <div className="flex-shrink-0">
          <div className="w-8 h-8 bg-primary-vibrant rounded-full flex items-center justify-center">
            <Bot className="w-4 h-4 text-white" />
          </div>
        </div>
      )}

      <div
        className={clsx(
          "max-w-[80%] rounded-3xl px-4 py-2 text-sm",
          isUser ? "bg-purple-light text-white" : "bg-gray-100 text-gray-900",
          // Make AI messages wider for better code block display
          !isUser && "max-w-[90%]",
        )}
      >
        <div className="break-words">
          {isUser ? (
            // Simple text for user messages
            <span className="whitespace-pre-wrap">{message.content}</span>
          ) : (
            <MarkdownViewer content={message.content} />
          )}
          {isStreaming && (
            <span className="inline-block ml-1">
              <span className="animate-pulse">|</span>
            </span>
          )}
        </div>

        <div
          className={clsx(
            "mt-1 text-xs opacity-70",
            isUser ? "text-right" : "text-left",
          )}
        >
          {message.timestamp.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </div>

      {isUser && (
        <div className="flex-shrink-0">
          <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
            <User className="w-4 h-4 text-gray-600" />
          </div>
        </div>
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex space-x-3 p-4">
      <div className="flex-shrink-0">
        <div className="w-8 h-8 bg-primary-vibrant rounded-full flex items-center justify-center">
          <Bot className="w-4 h-4 text-white" />
        </div>
      </div>

      <div className="bg-gray-100 rounded-lg px-4 py-2">
        <div className="flex items-center space-x-1">
          <Loader2 className="w-4 h-4 animate-spin text-gray-500" />
          <span className="text-sm text-gray-500">AI is thinking...</span>
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
      <div className="w-16 h-16 bg-primary-vibrant rounded-full flex items-center justify-center mb-4">
        <Bot className="w-8 h-8 text-white" />
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-2">
        Start a conversation
      </h3>
      <p className="text-gray-600 max-w-sm">
        Ask me to help you create workflows, analyze processes, or assist with
        any business automation needs.
      </p>
    </div>
  );
}

const helperOptions: string[] = [
  "Add a new node",
  "Create a sub flow",
  "Handle exceptions",
  "Test the workflow",
];

function HelperMessage({
  onSend,
}: {
  onSend: (message: string) => Promise<void>;
}) {
  return (
    <div className={clsx("flex space-x-3 py-1 px-3", "justify-start")}>
      <div className="flex-shrink-0">
        <div className="w-8 h-8 bg-primary-vibrant rounded-full flex items-center justify-center">
          <Bot className="w-4 h-4 text-white" />
        </div>
      </div>
      <div className="flex-1 flex flex-col justify-between p-4 bg-(--bg-light) rounded-2xl">
        <h3 className="text-md font-bold text-gray-800 mb-4">
          I'll help you start building your workflow
        </h3>
        <p className="text-sm font-medium text-gray-800">
          What do you need help with?
        </p>
        <div className="flex-col justify-between space-y-2 mt-4">
          {helperOptions.map((option) => (
            <button
              key={option}
              role="button"
              className="py-2 w-full bg-white border border-(--primary-dark) rounded-full text-sm text-gray-700 font-bold text-center cursor-pointer hover:bg-gray-50 transition"
              onClick={() => onSend(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MessageList({
  messages,
  isLoading = false,
  className,
  onSend,
}: MessageListProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }
  }, []);

  useEffect(() => {
    // Small delay to ensure DOM is updated
    const timer = setTimeout(scrollToBottom, 100);
    return () => clearTimeout(timer);
  }, [messages, scrollToBottom]);

  // Scroll to bottom when component mounts
  useEffect(() => {
    scrollToBottom();
  }, [scrollToBottom]);

  const hasMessages = messages.length > 0;

  return (
    <div
      ref={containerRef}
      data-testid="message-list"
      className={clsx("flex-1 overflow-y-auto pt-4", className)}
    >
      {!hasMessages ? (
        <div className={className}>
          <EmptyState />
          <HelperMessage onSend={onSend} />
        </div>
      ) : (
        <div className="min-h-full">
          <HelperMessage onSend={onSend} />
          {messages.map((message, index) => (
            <div
              key={message.id}
              data-testid={`message-${index}`}
              className={
                !message.isStreamComplete && index === messages.length - 1
                  ? "streaming"
                  : ""
              }
            >
              <MessageItem
                message={message}
                isLatest={index === messages.length - 1}
              />
            </div>
          ))}

          {isLoading && <TypingIndicator />}

          {/* Invisible element to scroll to */}
          <div ref={messagesEndRef} className="h-1" />
        </div>
      )}
    </div>
  );
}

export default MessageList;
