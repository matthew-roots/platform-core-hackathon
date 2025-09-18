import { useState, useCallback, KeyboardEvent, useRef, useEffect } from "react";
import { Send, Loader2, Plus, AudioLines } from "lucide-react";
import { clsx } from "clsx";

interface MessageInputProps {
  onSend: (message: string) => Promise<void>;
  isLoading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

export function MessageInput({
  onSend,
  isLoading = false,
  disabled = false,
  placeholder = "Type your message...",
  className,
}: MessageInputProps) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleMessageInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (e.target.value.length > 2000) {
      setMessage(e.target.value.slice(0, 2000));
      return;
    }
    setMessage(e.target.value);
  };

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [message]);

  const handleSend = useCallback(async () => {
    const trimmedMessage = message.trim();
    if (!trimmedMessage || isSending || disabled) return;

    setIsSending(true);
    try {
      await onSend(trimmedMessage);
      setMessage("");
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsSending(false);
    }
  }, [message, onSend, isSending, disabled]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  const canSend =
    message.trim().length > 0 && !isSending && !disabled && !isLoading;

  const PlusButton = () => (
    <button
      data-testid="plus-input-button"
      onClick={() => console.debug("Plus icon clicked")}
      disabled={!canSend}
      className={clsx(
        "p-2 rounded-lg transition-all duration-200",
        "focus:outline-none focus:ring-2 focus:ring-primary-vibrant focus:ring-offset-2",
        "hover:bg-primary-dark hover:shadow cursor-pointer",
      )}
      aria-label="Voice input"
    >
      <Plus className="w-4 h-4" />
    </button>
  );

  const DictateButton = () => (
    <button
      data-testid="voice-input-button"
      onClick={() => console.debug("Voice input clicked")}
      disabled={!canSend}
      className={clsx(
        "p-2 rounded-lg transition-all duration-200",
        "focus:outline-none focus:ring-2 focus:ring-primary-vibrant focus:ring-offset-2",
        "hover:bg-primary-dark hover:shadow cursor-pointer",
      )}
      aria-label="Voice input"
    >
      <AudioLines className="w-4 h-4" />
    </button>
  );

  const SendButton = () => (
    <button
      data-testid="send-button"
      onClick={handleSend}
      disabled={!canSend}
      className={clsx(
        "p-2 rounded-lg transition-all duration-200",
        "focus:outline-none focus:ring-2 focus:ring-primary-vibrant focus:ring-offset-2",
        canSend
          ? "bg-primary-vibrant text-white hover:bg-primary-dark shadow-sm hover:shadow cursor-pointer"
          : "bg-gray-100 text-gray-400 cursor-not-allowed",
      )}
      aria-label="Send message"
    >
      {isSending || isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <Send className="w-4 h-4" />
      )}
    </button>
  );

  return (
    <div
      className={clsx(
        "flex items-start space-x-2 p-4 border-t border-gray-200",
        className,
      )}
    >
      <PlusButton />

      <div className={`flex-1 relative ${message.length > 500 ? "pb-3" : ""}`}>
        <textarea
          ref={textareaRef}
          data-testid="chat-input"
          value={message}
          onChange={handleMessageInput}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || isLoading}
          className={clsx(
            "w-full flex items-center px-3 py-1 text-sm resize-none custom-scrollbar ",
            "focus:ring-0 focus:outline-none focus:border-transparent",
            "disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed",
            "placeholder-gray-400 text-sm",
            "min-h-[32px] max-h-[175px] overflow-y-auto",
          )}
          rows={1}
        />

        {/* Character count for long messages */}
        {message.length > 500 && (
          <div
            className={`absolute ${
              message.length > 500 ? "-bottom-2" : "bottom-1"
            } right-1 text-xs text-gray-400 bg-white px-1`}
          >
            {message.length}/2000
          </div>
        )}
      </div>
      <DictateButton />
      <SendButton />
    </div>
  );
}

export default MessageInput;
