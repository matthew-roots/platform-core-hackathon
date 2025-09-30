/**
 * Vercel AI SDK Frontend Type Definitions
 * 
 * This file contains comprehensive type definitions for the Vercel AI SDK
 * frontend implementation, including UI components, hooks, and real-time features.
 */

import type {
  UIMessage as Message,
  CreateMessage,
  UseChatOptions,
  UseCompletionOptions,
  UseAssistantOptions,
  ChatRequest,
  ChatRequestOptions,
  JSONValue,
  Tool,
  ToolInvocation,
  ToolChoice,
  UseAssistantHelpers,
  UseChatHelpers,
  UseCompletionHelpers,
  AssistantMessage,
  DataMessage,
} from 'ai/react';

import type { ReactNode, CSSProperties } from 'react';

// Re-export core types for convenience
export type {
  Message,
  CreateMessage,
  UseChatOptions,
  UseCompletionOptions,
  UseAssistantOptions,
  ChatRequest,
  ChatRequestOptions,
  JSONValue,
  Tool,
  ToolInvocation,
  ToolChoice,
  UseAssistantHelpers,
  UseChatHelpers,
  UseCompletionHelpers,
  AssistantMessage,
  DataMessage,
};

// ============================================================================
// UI Message Types
// ============================================================================

/**
 * Extended message type for UI display
 */
export interface UIMessage extends Message {
  /** Display status of the message */
  status: 'sending' | 'sent' | 'error' | 'streaming';
  /** Whether the message is being edited */
  isEditing?: boolean;
  /** Original content before editing */
  originalContent?: string;
  /** Message reactions */
  reactions?: MessageReaction[];
  /** Message attachments */
  attachments?: MessageAttachment[];
  /** Thread information */
  thread?: {
    id: string;
    parentId?: string;
    replyCount: number;
  };
  /** Display metadata */
  display?: {
    avatar?: string;
    username?: string;
    timestamp?: Date;
    isTyping?: boolean;
  };
}

/**
 * Message reaction type
 */
export interface MessageReaction {
  /** Reaction emoji or identifier */
  emoji: string;
  /** Users who reacted */
  users: string[];
  /** Total count */
  count: number;
}

/**
 * Message attachment type
 */
export interface MessageAttachment {
  /** Attachment ID */
  id: string;
  /** File name */
  name: string;
  /** MIME type */
  type: string;
  /** File size in bytes */
  size: number;
  /** File URL */
  url: string;
  /** Thumbnail URL for images/videos */
  thumbnailUrl?: string;
  /** Upload progress (0-100) */
  uploadProgress?: number;
  /** Upload status */
  status: 'uploading' | 'uploaded' | 'error';
}

// ============================================================================
// Chat UI Component Types
// ============================================================================

/**
 * Chat interface props
 */
export interface ChatInterfaceProps {
  /** Chat session ID */
  sessionId?: string;
  /** Initial messages */
  initialMessages?: Message[];
  /** System prompt */
  systemPrompt?: string;
  /** Available tools */
  tools?: Tool[];
  /** API endpoint */
  api?: string;
  /** UI configuration */
  config?: ChatUIConfig;
  /** Event handlers */
  handlers?: ChatEventHandlers;
  /** Custom components */
  components?: ChatComponents;
  /** Additional class name */
  className?: string;
  /** Inline styles */
  style?: CSSProperties;
}

/**
 * Chat UI configuration
 */
export interface ChatUIConfig {
  /** Theme configuration */
  theme?: 'light' | 'dark' | 'auto';
  /** Layout configuration */
  layout?: {
    /** Message list height */
    height?: string | number;
    /** Maximum width */
    maxWidth?: string | number;
    /** Show sidebar */
    sidebar?: boolean;
    /** Sidebar position */
    sidebarPosition?: 'left' | 'right';
  };
  /** Input configuration */
  input?: {
    /** Placeholder text */
    placeholder?: string;
    /** Maximum length */
    maxLength?: number;
    /** Allow multiline */
    multiline?: boolean;
    /** Show character count */
    showCharCount?: boolean;
    /** Auto-resize */
    autoResize?: boolean;
  };
  /** Message display configuration */
  messages?: {
    /** Show avatars */
    showAvatars?: boolean;
    /** Show timestamps */
    showTimestamps?: boolean;
    /** Timestamp format */
    timestampFormat?: string;
    /** Show status indicators */
    showStatus?: boolean;
    /** Enable reactions */
    enableReactions?: boolean;
    /** Enable threading */
    enableThreading?: boolean;
    /** Group messages by user */
    groupByUser?: boolean;
  };
  /** Features configuration */
  features?: {
    /** Enable voice input */
    voice?: boolean;
    /** Enable file attachments */
    attachments?: boolean;
    /** Enable markdown */
    markdown?: boolean;
    /** Enable code highlighting */
    codeHighlight?: boolean;
    /** Enable LaTeX rendering */
    latex?: boolean;
    /** Enable emoji picker */
    emoji?: boolean;
    /** Enable message search */
    search?: boolean;
    /** Enable export */
    export?: boolean;
  };
  /** Accessibility options */
  accessibility?: {
    /** Enable keyboard navigation */
    keyboardNavigation?: boolean;
    /** Enable screen reader support */
    screenReader?: boolean;
    /** High contrast mode */
    highContrast?: boolean;
    /** Font size adjustment */
    fontSize?: 'small' | 'medium' | 'large' | 'xl';
  };
}

/**
 * Chat event handlers
 */
export interface ChatEventHandlers {
  /** On message send */
  onSend?: (message: CreateMessage) => void | Promise<void>;
  /** On message receive */
  onReceive?: (message: Message) => void;
  /** On message edit */
  onEdit?: (id: string, content: string) => void | Promise<void>;
  /** On message delete */
  onDelete?: (id: string) => void | Promise<void>;
  /** On reaction add */
  onReaction?: (messageId: string, reaction: string) => void;
  /** On file upload */
  onFileUpload?: (file: File) => Promise<MessageAttachment>;
  /** On tool execution */
  onToolExecute?: (tool: ToolInvocation) => void;
  /** On error */
  onError?: (error: Error) => void;
  /** On typing state change */
  onTyping?: (isTyping: boolean) => void;
  /** On session change */
  onSessionChange?: (sessionId: string) => void;
}

/**
 * Custom chat components
 */
export interface ChatComponents {
  /** Custom message component */
  Message?: React.ComponentType<MessageComponentProps>;
  /** Custom input component */
  Input?: React.ComponentType<InputComponentProps>;
  /** Custom avatar component */
  Avatar?: React.ComponentType<AvatarComponentProps>;
  /** Custom tool component */
  Tool?: React.ComponentType<ToolComponentProps>;
  /** Custom attachment component */
  Attachment?: React.ComponentType<AttachmentComponentProps>;
  /** Custom loading component */
  Loading?: React.ComponentType<LoadingComponentProps>;
  /** Custom error component */
  Error?: React.ComponentType<ErrorComponentProps>;
  /** Custom empty state component */
  EmptyState?: React.ComponentType<EmptyStateComponentProps>;
}

/**
 * Message component props
 */
export interface MessageComponentProps {
  /** Message data */
  message: UIMessage;
  /** Whether this is the last message */
  isLast: boolean;
  /** Whether to show avatar */
  showAvatar?: boolean;
  /** Whether to show timestamp */
  showTimestamp?: boolean;
  /** Edit handler */
  onEdit?: (content: string) => void;
  /** Delete handler */
  onDelete?: () => void;
  /** Reaction handler */
  onReaction?: (reaction: string) => void;
  /** Reply handler */
  onReply?: () => void;
}

/**
 * Input component props
 */
export interface InputComponentProps {
  /** Input value */
  value: string;
  /** On value change */
  onChange: (value: string) => void;
  /** On submit */
  onSubmit: () => void;
  /** Is loading */
  isLoading?: boolean;
  /** Is disabled */
  isDisabled?: boolean;
  /** Placeholder text */
  placeholder?: string;
  /** Maximum length */
  maxLength?: number;
  /** Allow multiline */
  multiline?: boolean;
  /** On file select */
  onFileSelect?: (files: File[]) => void;
  /** On voice input */
  onVoiceInput?: () => void;
}

/**
 * Avatar component props
 */
export interface AvatarComponentProps {
  /** User role */
  role: 'user' | 'assistant' | 'system' | 'tool';
  /** Avatar URL */
  url?: string;
  /** User name */
  name?: string;
  /** Online status */
  isOnline?: boolean;
  /** Avatar size */
  size?: 'small' | 'medium' | 'large';
}

/**
 * Tool component props
 */
export interface ToolComponentProps {
  /** Tool invocation data */
  invocation: ToolInvocation;
  /** Tool result */
  result?: unknown;
  /** Is executing */
  isExecuting?: boolean;
  /** On retry */
  onRetry?: () => void;
  /** On cancel */
  onCancel?: () => void;
}

/**
 * Attachment component props
 */
export interface AttachmentComponentProps {
  /** Attachment data */
  attachment: MessageAttachment;
  /** On remove */
  onRemove?: () => void;
  /** On preview */
  onPreview?: () => void;
  /** On download */
  onDownload?: () => void;
}

/**
 * Loading component props
 */
export interface LoadingComponentProps {
  /** Loading message */
  message?: string;
  /** Show progress */
  showProgress?: boolean;
  /** Progress value (0-100) */
  progress?: number;
  /** Loading type */
  type?: 'spinner' | 'dots' | 'pulse' | 'skeleton';
}

/**
 * Error component props
 */
export interface ErrorComponentProps {
  /** Error object */
  error: Error;
  /** On retry */
  onRetry?: () => void;
  /** On dismiss */
  onDismiss?: () => void;
  /** Error type */
  type?: 'inline' | 'toast' | 'modal';
}

/**
 * Empty state component props
 */
export interface EmptyStateComponentProps {
  /** Title text */
  title?: string;
  /** Description text */
  description?: string;
  /** Action button text */
  actionText?: string;
  /** On action click */
  onAction?: () => void;
  /** Icon or illustration */
  icon?: ReactNode;
}

// ============================================================================
// Hook Extensions
// ============================================================================

/**
 * Extended useChat hook options
 */
export interface ExtendedUseChatOptions extends UseChatOptions {
  /** Session management */
  session?: {
    /** Session ID */
    id?: string;
    /** Auto-save messages */
    autoSave?: boolean;
    /** Save interval in ms */
    saveInterval?: number;
    /** Maximum messages to keep */
    maxMessages?: number;
  };
  /** Streaming configuration */
  streaming?: {
    /** Buffer size for chunks */
    bufferSize?: number;
    /** Chunk delay in ms */
    chunkDelay?: number;
    /** Show partial results */
    showPartial?: boolean;
  };
  /** Retry configuration */
  retry?: {
    /** Maximum retry attempts */
    maxAttempts?: number;
    /** Initial delay in ms */
    initialDelay?: number;
    /** Maximum delay in ms */
    maxDelay?: number;
    /** Retry on errors */
    retryOnError?: boolean;
  };
  /** Analytics configuration */
  analytics?: {
    /** Track message events */
    trackMessages?: boolean;
    /** Track tool usage */
    trackTools?: boolean;
    /** Track errors */
    trackErrors?: boolean;
    /** Custom analytics handler */
    onAnalytics?: (event: AnalyticsEvent) => void;
  };
}

/**
 * Analytics event
 */
export interface AnalyticsEvent {
  /** Event type */
  type: 'message_sent' | 'message_received' | 'tool_used' | 'error' | 'session_start' | 'session_end';
  /** Event timestamp */
  timestamp: Date;
  /** Event data */
  data: Record<string, unknown>;
  /** Session ID */
  sessionId?: string;
  /** User ID */
  userId?: string;
}

/**
 * Extended chat helpers
 */
export interface ExtendedChatHelpers extends UseChatHelpers {
  /** Edit a message */
  editMessage: (id: string, content: string) => void;
  /** Delete a message */
  deleteMessage: (id: string) => void;
  /** Add reaction to message */
  addReaction: (messageId: string, reaction: string) => void;
  /** Remove reaction from message */
  removeReaction: (messageId: string, reaction: string) => void;
  /** Start a thread */
  startThread: (messageId: string) => void;
  /** Reply in thread */
  replyInThread: (threadId: string, content: string) => void;
  /** Search messages */
  searchMessages: (query: string) => Message[];
  /** Export chat history */
  exportChat: (format: 'json' | 'markdown' | 'pdf') => void;
  /** Import chat history */
  importChat: (data: string | File) => void;
  /** Get session info */
  getSession: () => ChatSession;
  /** Update session */
  updateSession: (updates: Partial<ChatSession>) => void;
}

/**
 * Chat session info
 */
export interface ChatSession {
  /** Session ID */
  id: string;
  /** Session start time */
  startTime: Date;
  /** Last activity time */
  lastActivity: Date;
  /** Message count */
  messageCount: number;
  /** Token usage */
  tokenUsage: {
    input: number;
    output: number;
    total: number;
  };
  /** Session metadata */
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Real-time Features
// ============================================================================

/**
 * Presence state for collaborative features
 */
export interface PresenceState {
  /** User ID */
  userId: string;
  /** User name */
  userName?: string;
  /** User avatar */
  userAvatar?: string;
  /** Current cursor position */
  cursor?: {
    x: number;
    y: number;
  };
  /** Currently typing */
  isTyping?: boolean;
  /** Selected message ID */
  selectedMessageId?: string;
  /** User color for highlights */
  color?: string;
  /** Last seen timestamp */
  lastSeen: Date;
}

/**
 * Collaborative features configuration
 */
export interface CollaborativeConfig {
  /** Enable presence */
  enabled: boolean;
  /** Maximum collaborators */
  maxUsers?: number;
  /** Show cursors */
  showCursors?: boolean;
  /** Show typing indicators */
  showTypingIndicators?: boolean;
  /** Show user selections */
  showSelections?: boolean;
  /** Presence update interval */
  updateInterval?: number;
  /** Idle timeout */
  idleTimeout?: number;
}

/**
 * WebSocket connection state
 */
export interface WebSocketState {
  /** Connection status */
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
  /** Reconnect attempts */
  reconnectAttempts: number;
  /** Last error */
  error?: Error;
  /** Latency in ms */
  latency?: number;
  /** Connection quality */
  quality?: 'excellent' | 'good' | 'fair' | 'poor';
}

// ============================================================================
// Form and Validation Types
// ============================================================================

/**
 * Form field configuration for structured input
 */
export interface FormField {
  /** Field name */
  name: string;
  /** Field label */
  label: string;
  /** Field type */
  type: 'text' | 'number' | 'boolean' | 'select' | 'multiselect' | 'date' | 'file';
  /** Field description */
  description?: string;
  /** Is required */
  required?: boolean;
  /** Default value */
  defaultValue?: unknown;
  /** Validation rules */
  validation?: ValidationRule[];
  /** Options for select fields */
  options?: Array<{
    value: string;
    label: string;
    disabled?: boolean;
  }>;
  /** Conditional display */
  condition?: (values: Record<string, unknown>) => boolean;
  /** Field dependencies */
  dependencies?: string[];
}

/**
 * Validation rule
 */
export interface ValidationRule {
  /** Rule type */
  type: 'required' | 'min' | 'max' | 'pattern' | 'custom';
  /** Rule value */
  value?: unknown;
  /** Error message */
  message: string;
  /** Custom validator */
  validator?: (value: unknown, values: Record<string, unknown>) => boolean;
}

/**
 * Form submission result
 */
export interface FormSubmissionResult {
  /** Success status */
  success: boolean;
  /** Form data */
  data?: Record<string, unknown>;
  /** Validation errors */
  errors?: Record<string, string[]>;
  /** General error message */
  message?: string;
}

// ============================================================================
// Accessibility Types
// ============================================================================

/**
 * Accessibility configuration
 */
export interface AccessibilityConfig {
  /** ARIA labels */
  ariaLabels?: {
    chatInput?: string;
    sendButton?: string;
    messageList?: string;
    userMessage?: string;
    assistantMessage?: string;
    toolInvocation?: string;
    attachment?: string;
  };
  /** Keyboard shortcuts */
  keyboardShortcuts?: {
    send?: string;
    newLine?: string;
    clear?: string;
    focus?: string;
    escape?: string;
    search?: string;
  };
  /** Announcements for screen readers */
  announcements?: {
    messageSent?: string;
    messageReceived?: string;
    errorOccurred?: string;
    toolExecuting?: string;
    toolCompleted?: string;
  };
  /** Focus management */
  focusManagement?: {
    /** Auto-focus input on mount */
    autoFocus?: boolean;
    /** Trap focus in modal */
    trapFocus?: boolean;
    /** Restore focus on close */
    restoreFocus?: boolean;
  };
}

// ============================================================================
// Performance Types
// ============================================================================

/**
 * Performance metrics
 */
export interface PerformanceMetrics {
  /** Time to first byte */
  ttfb?: number;
  /** Time to first token */
  ttft?: number;
  /** Tokens per second */
  tokensPerSecond?: number;
  /** Total latency */
  totalLatency?: number;
  /** Render time */
  renderTime?: number;
  /** Memory usage */
  memoryUsage?: number;
}

/**
 * Performance configuration
 */
export interface PerformanceConfig {
  /** Enable performance monitoring */
  monitoring?: boolean;
  /** Virtual scrolling for long message lists */
  virtualScrolling?: boolean;
  /** Message batch size for rendering */
  batchSize?: number;
  /** Debounce input in ms */
  inputDebounce?: number;
  /** Throttle scroll events in ms */
  scrollThrottle?: number;
  /** Lazy load attachments */
  lazyLoadAttachments?: boolean;
  /** Image optimization */
  imageOptimization?: {
    /** Maximum width */
    maxWidth?: number;
    /** Maximum height */
    maxHeight?: number;
    /** Image quality (0-100) */
    quality?: number;
    /** Image format */
    format?: 'webp' | 'jpeg' | 'png';
  };
}

// ============================================================================
// Export Utility Types
// ============================================================================

/**
 * Chat export format
 */
export interface ChatExport {
  /** Export version */
  version: string;
  /** Export timestamp */
  exportedAt: Date;
  /** Session info */
  session: ChatSession;
  /** Messages */
  messages: Message[];
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Theme customization
 */
export interface ThemeCustomization {
  /** Color palette */
  colors?: {
    primary?: string;
    secondary?: string;
    background?: string;
    surface?: string;
    text?: string;
    textSecondary?: string;
    border?: string;
    error?: string;
    warning?: string;
    success?: string;
    info?: string;
  };
  /** Typography */
  typography?: {
    fontFamily?: string;
    fontSize?: {
      xs?: string;
      sm?: string;
      md?: string;
      lg?: string;
      xl?: string;
    };
    fontWeight?: {
      light?: number;
      regular?: number;
      medium?: number;
      semibold?: number;
      bold?: number;
    };
    lineHeight?: {
      tight?: number;
      normal?: number;
      relaxed?: number;
    };
  };
  /** Spacing */
  spacing?: {
    xs?: string;
    sm?: string;
    md?: string;
    lg?: string;
    xl?: string;
  };
  /** Border radius */
  borderRadius?: {
    sm?: string;
    md?: string;
    lg?: string;
    full?: string;
  };
  /** Shadows */
  shadows?: {
    sm?: string;
    md?: string;
    lg?: string;
    xl?: string;
  };
  /** Transitions */
  transitions?: {
    fast?: string;
    normal?: string;
    slow?: string;
  };
}

/**
 * Notification preferences
 */
export interface NotificationPreferences {
  /** Show notifications */
  enabled?: boolean;
  /** Notification types */
  types?: {
    message?: boolean;
    mention?: boolean;
    reaction?: boolean;
    error?: boolean;
    tool?: boolean;
  };
  /** Notification position */
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  /** Auto-dismiss timeout */
  timeout?: number;
  /** Play sound */
  sound?: boolean;
  /** Desktop notifications */
  desktop?: boolean;
}

// ============================================================================
// Additional Types from Prompt 01_02
// ============================================================================

/**
 * Workflow chunk for progressive rendering
 */
export interface WorkflowChunk {
  id: string;
  type: 'workflow_chunk';
  phase: string;
  component: string;
  data: any;
  progress: number;
  timestamp: number;
}

/**
 * Canvas integration for workflow visualization
 */
export interface CanvasAction {
  type: 'create_node' | 'update_node' | 'delete_node' | 'create_edge';
  payload: any;
  source: 'ai' | 'user';
  timestamp: number;
}

/**
 * XState context for state management
 */
export interface AIStateMachineContext {
  messages: Message[];  // Use native Message type
  workflowSpec?: any;
  error?: Error;
  connectionStatus: 'connected' | 'connecting' | 'disconnected';
  retryCount: number;
}

/**
 * Custom hook options extending Vercel's
 */
export interface UseAIChatOptions {
  sessionId?: string;
  organizationId?: string;
  onWorkflowChunk?: (chunk: WorkflowChunk) => void;
  enableStreaming?: boolean;
  autoRetry?: boolean;
}