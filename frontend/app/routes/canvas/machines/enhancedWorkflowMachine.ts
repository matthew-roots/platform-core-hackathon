// enhancedWorkflowMachine.ts
import { createMachine, assign } from 'xstate';
import type { Node, Edge } from '@xyflow/react';
import type { WorkflowContext, GlobalSettings, NodeData } from '../lib/workflow-transformer';

// Extended context to include chat state
export interface EnhancedWorkflowContext extends WorkflowContext {
  chat: {
    isOpen: boolean;
    messages: ChatMessage[];
    currentMessage: string;
    isStreaming: boolean;
    connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
    sessionId: string | null;
  };
  ui: {
    selectedNodeId: string | null;
    isModalOpen: boolean;
    isStepsLibraryOpen: boolean;
    undoStack: any[];
    redoStack: any[];
  };
}

export interface ChatMessage {
  id: string;
  type: 'user' | 'assistant' | 'system' | 'tool_call' | 'status';
  content: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

// Enhanced events including chat events
export type EnhancedWorkflowEvent =
  // Existing canvas events
  | { type: 'NODE.ADD'; nodeType: string; position?: { x: number; y: number } }
  | { type: 'NODE.SELECT'; nodeId: string }
  | { type: 'NODE.DESELECT' }
  | { type: 'NODE.UPDATE'; nodeId: string; data: any }
  | { type: 'NODES.UPDATE'; nodes: Node<NodeData>[] }
  | { type: 'EDGES.UPDATE'; edges: Edge[] }
  | { type: 'CANVAS.CLEAR' }
  | { type: 'CONFIG.SAVE'; nodeId: string; config: any }
  | { type: 'CONFIG.UPDATE'; nodeId: string; config: any }
  | { type: 'GLOBAL_SETTINGS.SAVE'; settings: GlobalSettings }

  // AI-driven canvas events
  | { type: 'AI.ADD_NODE'; nodeData: any }
  | { type: 'AI.UPDATE_NODE'; nodeId: string; data: any }
  | { type: 'AI.CONNECT_NODES'; sourceId: string; targetId: string }
  | { type: 'AI.DELETE_ELEMENTS'; nodeIds?: string[]; edgeIds?: string[] }
  | { type: 'AI.MOVE_NODE'; nodeId: string; position: { x: number; y: number } }

  // Chat events
  | { type: 'CHAT.OPEN' }
  | { type: 'CHAT.CLOSE' }
  | { type: 'CHAT.TOGGLE' }
  | { type: 'CHAT.SEND_MESSAGE'; message: string }
  | { type: 'CHAT.MESSAGE_RECEIVED'; message: ChatMessage }
  | { type: 'CHAT.STREAMING_START' }
  | { type: 'CHAT.STREAMING_CHUNK'; content: string; messageId: string }
  | { type: 'CHAT.STREAMING_END' }
  | { type: 'CHAT.CONNECTION_STATUS'; status: 'disconnected' | 'connecting' | 'connected' | 'error' }
  | { type: 'CHAT.SESSION_CREATED'; sessionId: string }

  // UI events
  | { type: 'UI.MODAL.OPEN'; nodeId?: string }
  | { type: 'UI.MODAL.CLOSE' }
  | { type: 'UI.STEPS_LIBRARY.TOGGLE' }
  | { type: 'UI.UNDO' }
  | { type: 'UI.REDO' };

// Generate unique ID for nodes
function generateNodeId(): string {
  return `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// Find a good position for a new node
function findNodePosition(existingNodes: Node[], suggestedPosition?: { x: number; y: number }): { x: number; y: number } {
  if (suggestedPosition) {
    return suggestedPosition;
  }

  // Simple positioning logic - could be enhanced
  const baseX = 100;
  const baseY = 100;
  const offset = existingNodes.length * 150;

  return { x: baseX + (offset % 600), y: baseY + Math.floor(offset / 600) * 200 };
}

export const enhancedWorkflowMachine = createMachine({
  id: 'enhancedWorkflow',
  types: {} as {
    context: EnhancedWorkflowContext;
    events: EnhancedWorkflowEvent;
  },
  initial: 'idle',
  context: {
    // Canvas state
    nodes: [],
    edges: [],
    latestNodeId: null,
    selectedNodeId: null,
    globalSettings: {
      name: '',
      version: '1.0.0',
      namespace: 'default',
      output: {}
    },

    // Chat state
    chat: {
      isOpen: false,
      messages: [],
      currentMessage: '',
      isStreaming: false,
      connectionStatus: 'disconnected',
      sessionId: null,
    },

    // UI state
    ui: {
      selectedNodeId: null,
      isModalOpen: false,
      isStepsLibraryOpen: true,
      undoStack: [],
      redoStack: [],
    },
  },

  states: {
    idle: {
      on: {
        // Canvas operations
        'NODE.ADD': {
          actions: assign(({ context, event }) => {
            const nodeId = generateNodeId();
            const position = findNodePosition(context.nodes, event.position);

            const newNode: Node<NodeData> = {
              id: nodeId,
              type: event.nodeType,
              position,
              data: {
                label: event.nodeType,
                type: event.nodeType,
                config: {},
              },
            };

            return {
              ...context,
              nodes: [...context.nodes, newNode],
              latestNodeId: nodeId,
              ui: {
                ...context.ui,
                selectedNodeId: nodeId,
                // Add to undo stack
                undoStack: [...context.ui.undoStack, {
                  type: 'NODE.ADD',
                  nodeId,
                  undo: () => ({ type: 'NODE.DELETE', nodeId }),
                }],
                redoStack: [], // Clear redo stack on new action
              }
            };
          }),
        },

        'NODE.SELECT': {
          actions: assign(({ context, event }) => ({
            ...context,
            selectedNodeId: event.nodeId,
            ui: {
              ...context.ui,
              selectedNodeId: event.nodeId,
            }
          })),
        },

        'NODES.UPDATE': {
          actions: assign(({ context, event }) => ({
            ...context,
            nodes: event.nodes,
          })),
        },

        'EDGES.UPDATE': {
          actions: assign(({ context, event }) => ({
            ...context,
            edges: event.edges,
          })),
        },

        'CONFIG.SAVE': {
          actions: assign(({ context, event }) => {
            const updatedNodes = context.nodes.map(node =>
              node.id === event.nodeId
                ? { ...node, data: { ...node.data, config: { ...node.data.config, ...event.config } } }
                : node
            );
            return {
              ...context,
              nodes: updatedNodes,
            };
          }),
        },

        'CONFIG.UPDATE': {
          actions: assign(({ context, event }) => {
            const updatedNodes = context.nodes.map(node =>
              node.id === event.nodeId
                ? { ...node, data: { ...node.data, config: { ...node.data.config, ...event.config } } }
                : node
            );
            return {
              ...context,
              nodes: updatedNodes,
            };
          }),
        },

        'GLOBAL_SETTINGS.SAVE': {
          actions: assign(({ context, event }) => ({
            ...context,
            globalSettings: { ...context.globalSettings, ...event.settings },
          })),
        },

        // AI-driven canvas operations
        'AI.ADD_NODE': {
          actions: assign(({ context, event }) => {
            const nodeId = generateNodeId();
            const position = event.nodeData.position || findNodePosition(context.nodes);

            const newNode: Node<NodeData> = {
              id: nodeId,
              type: event.nodeData.type,
              position,
              data: {
                label: event.nodeData.data?.label || event.nodeData.type,
                type: event.nodeData.type,
                config: event.nodeData.data?.config || {},
              },
            };

            return {
              ...context,
              nodes: [...context.nodes, newNode],
              latestNodeId: nodeId,
            };
          }),
        },

        'AI.CONNECT_NODES': {
          actions: assign(({ context, event }) => {
            const newEdge: Edge = {
              id: `edge_${event.sourceId}_${event.targetId}`,
              source: event.sourceId,
              target: event.targetId,
              type: 'default',
            };

            return {
              ...context,
              edges: [...context.edges, newEdge],
            };
          }),
        },

        // Chat operations
        'CHAT.OPEN': {
          actions: assign(({ context }) => ({
            ...context,
            chat: {
              ...context.chat,
              isOpen: true,
            }
          })),
        },

        'CHAT.CLOSE': {
          actions: assign(({ context }) => ({
            ...context,
            chat: {
              ...context.chat,
              isOpen: false,
            }
          })),
        },

        'CHAT.TOGGLE': {
          actions: assign(({ context }) => ({
            ...context,
            chat: {
              ...context.chat,
              isOpen: !context.chat.isOpen,
            }
          })),
        },

        'CHAT.MESSAGE_RECEIVED': {
          actions: assign(({ context, event }) => ({
            ...context,
            chat: {
              ...context.chat,
              messages: [...context.chat.messages, event.message],
            }
          })),
        },

        'CHAT.STREAMING_START': {
          actions: assign(({ context }) => ({
            ...context,
            chat: {
              ...context.chat,
              isStreaming: true,
            }
          })),
        },

        'CHAT.STREAMING_END': {
          actions: assign(({ context }) => ({
            ...context,
            chat: {
              ...context.chat,
              isStreaming: false,
            }
          })),
        },

        'CHAT.CONNECTION_STATUS': {
          actions: assign(({ context, event }) => ({
            ...context,
            chat: {
              ...context.chat,
              connectionStatus: event.status,
            }
          })),
        },

        'CHAT.SESSION_CREATED': {
          actions: assign(({ context, event }) => ({
            ...context,
            chat: {
              ...context.chat,
              sessionId: event.sessionId,
            }
          })),
        },

        // UI operations
        'UI.MODAL.OPEN': {
          actions: assign(({ context, event }) => ({
            ...context,
            ui: {
              ...context.ui,
              isModalOpen: true,
              selectedNodeId: event.nodeId || context.ui.selectedNodeId,
            }
          })),
        },

        'UI.MODAL.CLOSE': {
          actions: assign(({ context }) => ({
            ...context,
            ui: {
              ...context.ui,
              isModalOpen: false,
            }
          })),
        },

        'UI.STEPS_LIBRARY.TOGGLE': {
          actions: assign(({ context }) => ({
            ...context,
            ui: {
              ...context.ui,
              isStepsLibraryOpen: !context.ui.isStepsLibraryOpen,
            }
          })),
        },
      },
    },

    // State for when AI is processing - prevents user canvas interactions
    aiProcessing: {
      on: {
        'AI.ADD_NODE': {
          target: 'idle',
          actions: assign(({ context, event }) => {
            // Same logic as in idle state
            const nodeId = generateNodeId();
            const position = event.nodeData.position || findNodePosition(context.nodes);

            const newNode: Node<NodeData> = {
              id: nodeId,
              type: event.nodeData.type,
              position,
              data: {
                label: event.nodeData.data?.label || event.nodeData.type,
                type: event.nodeData.type,
                config: event.nodeData.data?.config || {},
              },
            };

            return {
              ...context,
              nodes: [...context.nodes, newNode],
              latestNodeId: nodeId,
            };
          }),
        },

        'CHAT.STREAMING_END': {
          target: 'idle',
        },

        // Allow chat operations even during AI processing
        'CHAT.OPEN': {
          actions: assign(({ context }) => ({
            ...context,
            chat: {
              ...context.chat,
              isOpen: true,
            }
          })),
        },

        'CHAT.CLOSE': {
          actions: assign(({ context }) => ({
            ...context,
            chat: {
              ...context.chat,
              isOpen: false,
            }
          })),
        },
      },
    },
  },
});
