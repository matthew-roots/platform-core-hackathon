/**
 * Global State Types
 * Defines all types used across the xState event bus system
 */

import type { Node, Edge } from '@xyflow/react';
import type { GlobalSettings, NodeData } from '../../routes/canvas/lib/workflow-transformer';

// Core message types for chat
export interface ChatMessage {
  id: string;
  type: 'user' | 'assistant' | 'system' | 'tool_call' | 'tool_result' | 'status';
  content: string;
  timestamp: Date;
  metadata?: Record<string, any>;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
}

// Tool calling types for AI SDK integration
export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ToolResult {
  toolCallId: string;
  result: any;
  success: boolean;
  error?: string;
}

// Canvas-specific types
export interface CanvasState {
  nodes: Node<NodeData>[];
  edges: Edge[];
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
  isReadOnly: boolean;
}

// Chat state
export interface ChatState {
  isOpen: boolean;
  messages: ChatMessage[];
  currentInput: string;
  isStreaming: boolean;
  streamingMessageId: string | null;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  sessionId: string | null;
  context: ChatContextData;
}

// Chat context - data available to the AI
export interface ChatContextData {
  currentWorkflow?: {
    id: string;
    name: string;
    specification: any;
    nodes: Node<NodeData>[];
    edges: Edge[];
  };
  selectedElements?: {
    nodeIds: string[];
    edgeIds: string[];
  };
  stepLibrary?: Array<{
    id: string;
    name: string;
    schema: any;
  }>;
  customPrompt?: string;
}

// UI state for global concerns
export interface UIState {
  modals: {
    configuration: {
      isOpen: boolean;
      nodeId: string | null;
    };
    stepLibrary: {
      isOpen: boolean;
    };
    settings: {
      isOpen: boolean;
    };
  };
  panels: {
    chat: {
      isVisible: boolean;
      width: number;
    };
    properties: {
      isVisible: boolean;
      width: number;
    };
  };
  notifications: Array<{
    id: string;
    type: 'info' | 'success' | 'warning' | 'error';
    message: string;
    timestamp: Date;
    autoHide?: boolean;
  }>;
}

// History state for undo/redo
export interface HistoryAction {
  id: string;
  type: string;
  timestamp: Date;
  data: any;
  description: string;
  undo: () => GlobalEvent;
  redo?: () => GlobalEvent;
}

export interface HistoryState {
  undoStack: HistoryAction[];
  redoStack: HistoryAction[];
  maxHistorySize: number;
}

// Global application context
export interface GlobalContext {
  canvas: CanvasState;
  chat: ChatState;
  ui: UIState;
  history: HistoryState;
  globalSettings: GlobalSettings;
  session: {
    userId: string;
    organizationId: string;
    workflowId: string | null;
    permissions: string[];
  };
}

// All possible events in the system
export type GlobalEvent =
  // Canvas events
  | { type: 'CANVAS.NODES.UPDATE'; nodes: Node<NodeData>[] }
  | { type: 'CANVAS.EDGES.UPDATE'; edges: Edge[] }
  | { type: 'CANVAS.NODE.ADD'; nodeType: string; position?: { x: number; y: number }; data?: any }
  | { type: 'CANVAS.NODE.DELETE'; nodeIds: string[] }
  | { type: 'CANVAS.NODE.SELECT'; nodeIds: string[] }
  | { type: 'CANVAS.NODE.DESELECT' }
  | { type: 'CANVAS.NODE.UPDATE'; nodeId: string; data: Partial<NodeData> }
  | { type: 'CANVAS.EDGE.ADD'; connection: { source: string; target: string; sourceHandle?: string; targetHandle?: string } }
  | { type: 'CANVAS.EDGE.DELETE'; edgeIds: string[] }
  | { type: 'CANVAS.VIEWPORT.CHANGE'; viewport: { x: number; y: number; zoom: number } }
  | { type: 'CANVAS.CLEAR' }
  | { type: 'CANVAS.READONLY.SET'; isReadOnly: boolean }

  // AI-driven canvas events (from tool calls)
  | { type: 'AI.CANVAS.NODE.ADD'; nodeData: { type: string; position?: { x: number; y: number }; data: any } }
  | { type: 'AI.CANVAS.NODE.UPDATE'; nodeId: string; data: any }
  | { type: 'AI.CANVAS.NODE.DELETE'; nodeIds: string[] }
  | { type: 'AI.CANVAS.EDGE.ADD'; sourceId: string; targetId: string; sourceHandle?: string; targetHandle?: string }
  | { type: 'AI.CANVAS.EDGE.DELETE'; edgeIds: string[] }
  | { type: 'AI.CANVAS.WORKFLOW.GENERATE'; specification: any }
  | { type: 'AI.CANVAS.WORKFLOW.VALIDATE'; workflowData: any }

  // Chat events
  | { type: 'CHAT.OPEN' }
  | { type: 'CHAT.CLOSE' }
  | { type: 'CHAT.INPUT.CHANGE'; input: string }
  | { type: 'CHAT.MESSAGE.SEND'; message: string }
  | { type: 'CHAT.MESSAGE.RECEIVED'; message: ChatMessage }
  | { type: 'CHAT.STREAMING.START'; messageId: string }
  | { type: 'CHAT.STREAMING.CHUNK'; messageId: string; content: string }
  | { type: 'CHAT.STREAMING.END'; messageId: string }
  | { type: 'CHAT.CONNECTION.STATUS'; status: 'disconnected' | 'connecting' | 'connected' | 'error' }
  | { type: 'CHAT.SESSION.CREATE'; sessionId: string }
  | { type: 'CHAT.CONTEXT.UPDATE'; context: Partial<ChatContextData> }
  | { type: 'CHAT.TOOL.CALL'; toolCall: ToolCall }
  | { type: 'CHAT.TOOL.RESULT'; toolResult: ToolResult }

  // UI events
  | { type: 'UI.MODAL.CONFIGURATION.OPEN'; nodeId?: string }
  | { type: 'UI.MODAL.CONFIGURATION.CLOSE' }
  | { type: 'UI.MODAL.STEP_LIBRARY.TOGGLE' }
  | { type: 'UI.MODAL.SETTINGS.OPEN' }
  | { type: 'UI.MODAL.SETTINGS.CLOSE' }
  | { type: 'UI.PANEL.CHAT.RESIZE'; width: number }
  | { type: 'UI.PANEL.PROPERTIES.TOGGLE' }
  | { type: 'UI.PANEL.PROPERTIES.RESIZE'; width: number }
  | { type: 'UI.NOTIFICATION.ADD'; notification: Omit<UIState['notifications'][0], 'id' | 'timestamp'> }
  | { type: 'UI.NOTIFICATION.REMOVE'; notificationId: string }
  | { type: 'UI.NOTIFICATION.CLEAR' }

  // History events
  | { type: 'HISTORY.UNDO' }
  | { type: 'HISTORY.REDO' }
  | { type: 'HISTORY.CLEAR' }
  | { type: 'HISTORY.ACTION.ADD'; action: Omit<HistoryAction, 'id' | 'timestamp'> }

  // Global settings events
  | { type: 'SETTINGS.UPDATE'; settings: Partial<GlobalSettings> }
  | { type: 'SETTINGS.SAVE' }
  | { type: 'SETTINGS.LOAD' }

  // Session events
  | { type: 'SESSION.INITIALIZE'; session: GlobalContext['session'] }
  | { type: 'SESSION.WORKFLOW.CHANGE'; workflowId: string }
  | { type: 'SESSION.PERMISSIONS.UPDATE'; permissions: string[] };

// Actor-specific event types for type safety
export type CanvasEvent = Extract<GlobalEvent, { type: `CANVAS.${string}` | `AI.CANVAS.${string}` }>;
export type ChatEvent = Extract<GlobalEvent, { type: `CHAT.${string}` }>;
export type UIEvent = Extract<GlobalEvent, { type: `UI.${string}` }>;
export type HistoryEvent = Extract<GlobalEvent, { type: `HISTORY.${string}` }>;

// Tool definitions for AI SDK integration
export interface WorkflowTool {
  name: 'workflowCanvas';
  description: 'Tool for manipulating the workflow canvas';
  parameters: {
    action: 'addNode' | 'updateNode' | 'deleteNode' | 'addEdge' | 'deleteEdge' | 'generateWorkflow' | 'validateWorkflow';
    data: any;
  };
}

// Response types for AI tools
export interface ToolResponse {
  success: boolean;
  data?: any;
  error?: string;
  message?: string;
}
