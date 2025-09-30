/**
 * Global Event Bus Machine
 * Central state machine that orchestrates all application state and actors
 */

import { createMachine, assign, sendTo } from 'xstate';
import type {
  GlobalContext,
  GlobalEvent,
  ChatMessage,
  HistoryAction,
  ChatContextData,
} from './types';
import type { Node, Edge } from '@xyflow/react';
import type { NodeData } from '../../routes/canvas/lib/workflow-transformer';

// Utility functions
const generateId = () => `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const generateNodePosition = (existingNodes: Node[], suggestedPosition?: { x: number; y: number }) => {
  if (suggestedPosition) return suggestedPosition;

  const baseX = 100;
  const baseY = 100;
  const offset = existingNodes.length * 150;

  return {
    x: baseX + (offset % 600),
    y: baseY + Math.floor(offset / 600) * 200
  };
};

const createHistoryAction = (
  type: string,
  data: any,
  description: string,
  undoEvent: GlobalEvent
): HistoryAction => ({
  id: generateId(),
  type,
  timestamp: new Date(),
  data,
  description,
  undo: () => undoEvent,
});

const updateChatContext = (
  currentContext: ChatContextData,
  nodes: Node<NodeData>[],
  edges: Edge[],
  selectedNodeIds: string[],
  selectedEdgeIds: string[],
  workflowId: string | null
): ChatContextData => ({
  ...currentContext,
  currentWorkflow: workflowId ? {
    id: workflowId,
    name: currentContext.currentWorkflow?.name || 'Untitled Workflow',
    specification: currentContext.currentWorkflow?.specification || {},
    nodes,
    edges,
  } : undefined,
  selectedElements: {
    nodeIds: selectedNodeIds,
    edgeIds: selectedEdgeIds,
  },
});

export const globalEventBusMachine = createMachine({
  id: 'globalEventBus',
  types: {} as {
    context: GlobalContext;
    events: GlobalEvent;
  },
  initial: 'initializing',

  context: {
    canvas: {
      nodes: [],
      edges: [],
      selectedNodeIds: [],
      selectedEdgeIds: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      isReadOnly: false,
    },
    chat: {
      isOpen: false,
      messages: [],
      currentInput: '',
      isStreaming: false,
      streamingMessageId: null,
      connectionStatus: 'disconnected',
      sessionId: null,
      context: {},
    },
    ui: {
      modals: {
        configuration: { isOpen: false, nodeId: null },
        stepLibrary: { isOpen: true },
        settings: { isOpen: false },
      },
      panels: {
        chat: { isVisible: false, width: 400 },
        properties: { isVisible: true, width: 300 },
      },
      notifications: [],
    },
    history: {
      undoStack: [],
      redoStack: [],
      maxHistorySize: 50,
    },
    globalSettings: {
      name: '',
      version: '1.0.0',
      namespace: 'default',
      output: {},
    },
    session: {
      userId: '',
      organizationId: '',
      workflowId: null,
      permissions: [],
    },
  },

  states: {
    initializing: {
      on: {
        'SESSION.INITIALIZE': {
          target: 'idle',
          actions: assign(({ event }) => ({
            session: event.session,
          })),
        },
      },
    },

    idle: {
      on: {
        // Canvas Events
        'CANVAS.NODES.UPDATE': {
          actions: [
            assign(({ context, event }) => ({
              canvas: {
                ...context.canvas,
                nodes: event.nodes,
              },
              chat: {
                ...context.chat,
                context: updateChatContext(
                  context.chat.context,
                  event.nodes,
                  context.canvas.edges,
                  context.canvas.selectedNodeIds,
                  context.canvas.selectedEdgeIds,
                  context.session.workflowId
                ),
              },
            })),
          ],
        },

        'CANVAS.EDGES.UPDATE': {
          actions: [
            assign(({ context, event }) => ({
              canvas: {
                ...context.canvas,
                edges: event.edges,
              },
              chat: {
                ...context.chat,
                context: updateChatContext(
                  context.chat.context,
                  context.canvas.nodes,
                  event.edges,
                  context.canvas.selectedNodeIds,
                  context.canvas.selectedEdgeIds,
                  context.session.workflowId
                ),
              },
            })),
          ],
        },

        'CANVAS.NODE.ADD': {
          actions: [
            assign(({ context, event }) => {
              const nodeId = generateId();
              const position = generateNodePosition(context.canvas.nodes, event.position);

              const newNode: Node<NodeData> = {
                id: nodeId,
                type: event.nodeType,
                position,
                data: {
                  label: event.nodeType,
                  type: event.nodeType,
                  config: {},
                  ...event.data,
                },
              };

              const newNodes = [...context.canvas.nodes, newNode];

              return {
                canvas: {
                  ...context.canvas,
                  nodes: newNodes,
                  selectedNodeIds: [nodeId],
                },
                chat: {
                  ...context.chat,
                  context: updateChatContext(
                    context.chat.context,
                    newNodes,
                    context.canvas.edges,
                    [nodeId],
                    context.canvas.selectedEdgeIds,
                    context.session.workflowId
                  ),
                },
                history: {
                  ...context.history,
                  undoStack: [
                    ...context.history.undoStack.slice(-context.history.maxHistorySize + 1),
                    createHistoryAction(
                      'NODE.ADD',
                      { nodeId, nodeType: event.nodeType },
                      `Added ${event.nodeType} node`,
                      { type: 'CANVAS.NODE.DELETE', nodeIds: [nodeId] }
                    ),
                  ],
                  redoStack: [],
                },
              };
            }),
          ],
        },

        'CANVAS.NODE.DELETE': {
          actions: [
            assign(({ context, event }) => {
              const deletedNodes = context.canvas.nodes.filter(node =>
                event.nodeIds.includes(node.id)
              );
              const remainingNodes = context.canvas.nodes.filter(node =>
                !event.nodeIds.includes(node.id)
              );

              // Also remove edges connected to deleted nodes
              const remainingEdges = context.canvas.edges.filter(edge =>
                !event.nodeIds.includes(edge.source) && !event.nodeIds.includes(edge.target)
              );

              return {
                canvas: {
                  ...context.canvas,
                  nodes: remainingNodes,
                  edges: remainingEdges,
                  selectedNodeIds: context.canvas.selectedNodeIds.filter(id =>
                    !event.nodeIds.includes(id)
                  ),
                },
                history: {
                  ...context.history,
                  undoStack: [
                    ...context.history.undoStack.slice(-context.history.maxHistorySize + 1),
                    createHistoryAction(
                      'NODE.DELETE',
                      { deletedNodes },
                      `Deleted ${event.nodeIds.length} node(s)`,
                      { type: 'CANVAS.NODES.UPDATE', nodes: context.canvas.nodes }
                    ),
                  ],
                  redoStack: [],
                },
              };
            }),
          ],
        },

        'CANVAS.NODE.SELECT': {
          actions: [
            assign(({ context, event }) => ({
              canvas: {
                ...context.canvas,
                selectedNodeIds: event.nodeIds,
              },
              chat: {
                ...context.chat,
                context: updateChatContext(
                  context.chat.context,
                  context.canvas.nodes,
                  context.canvas.edges,
                  event.nodeIds,
                  context.canvas.selectedEdgeIds,
                  context.session.workflowId
                ),
              },
            })),
          ],
        },

        'CANVAS.NODE.UPDATE': {
          actions: [
            assign(({ context, event }) => {
              const updatedNodes = context.canvas.nodes.map(node =>
                node.id === event.nodeId
                  ? { ...node, data: { ...node.data, ...event.data } }
                  : node
              );

              return {
                canvas: {
                  ...context.canvas,
                  nodes: updatedNodes,
                },
                chat: {
                  ...context.chat,
                  context: updateChatContext(
                    context.chat.context,
                    updatedNodes,
                    context.canvas.edges,
                    context.canvas.selectedNodeIds,
                    context.canvas.selectedEdgeIds,
                    context.session.workflowId
                  ),
                },
              };
            }),
          ],
        },

        // AI Canvas Events
        'AI.CANVAS.NODE.ADD': {
          actions: [
            assign(({ context, event }) => {
              const nodeId = generateId();
              const position = generateNodePosition(context.canvas.nodes, event.nodeData.position);

              const newNode: Node<NodeData> = {
                id: nodeId,
                type: event.nodeData.type,
                position,
                data: {
                  label: event.nodeData.data?.label || event.nodeData.type,
                  type: event.nodeData.type,
                  config: event.nodeData.data?.config || {},
                  ...event.nodeData.data,
                },
              };

              const newNodes = [...context.canvas.nodes, newNode];

              return {
                canvas: {
                  ...context.canvas,
                  nodes: newNodes,
                },
                chat: {
                  ...context.chat,
                  context: updateChatContext(
                    context.chat.context,
                    newNodes,
                    context.canvas.edges,
                    context.canvas.selectedNodeIds,
                    context.canvas.selectedEdgeIds,
                    context.session.workflowId
                  ),
                },
                history: {
                  ...context.history,
                  undoStack: [
                    ...context.history.undoStack.slice(-context.history.maxHistorySize + 1),
                    createHistoryAction(
                      'AI.NODE.ADD',
                      { nodeId, nodeData: event.nodeData },
                      `AI added ${event.nodeData.type} node`,
                      { type: 'CANVAS.NODE.DELETE', nodeIds: [nodeId] }
                    ),
                  ],
                  redoStack: [],
                },
              };
            }),
          ],
        },

        'AI.CANVAS.EDGE.ADD': {
          actions: [
            assign(({ context, event }) => {
              const edgeId = `edge-${event.sourceId}-${event.targetId}`;
              const newEdge: Edge = {
                id: edgeId,
                source: event.sourceId,
                target: event.targetId,
                sourceHandle: event.sourceHandle,
                targetHandle: event.targetHandle,
                type: 'default',
              };

              const newEdges = [...context.canvas.edges, newEdge];

              return {
                canvas: {
                  ...context.canvas,
                  edges: newEdges,
                },
                chat: {
                  ...context.chat,
                  context: updateChatContext(
                    context.chat.context,
                    context.canvas.nodes,
                    newEdges,
                    context.canvas.selectedNodeIds,
                    context.canvas.selectedEdgeIds,
                    context.session.workflowId
                  ),
                },
                history: {
                  ...context.history,
                  undoStack: [
                    ...context.history.undoStack.slice(-context.history.maxHistorySize + 1),
                    createHistoryAction(
                      'AI.EDGE.ADD',
                      { edgeId, sourceId: event.sourceId, targetId: event.targetId },
                      'AI connected nodes',
                      { type: 'CANVAS.EDGE.DELETE', edgeIds: [edgeId] }
                    ),
                  ],
                  redoStack: [],
                },
              };
            }),
          ],
        },

        // Chat Events
        'CHAT.OPEN': {
          actions: [
            assign(({ context }) => ({
              chat: { ...context.chat, isOpen: true },
              ui: {
                ...context.ui,
                panels: {
                  ...context.ui.panels,
                  chat: { ...context.ui.panels.chat, isVisible: true },
                },
              },
            })),
          ],
        },

        'CHAT.CLOSE': {
          actions: [
            assign(({ context }) => ({
              chat: { ...context.chat, isOpen: false },
              ui: {
                ...context.ui,
                panels: {
                  ...context.ui.panels,
                  chat: { ...context.ui.panels.chat, isVisible: false },
                },
              },
            })),
          ],
        },

        'CHAT.MESSAGE.SEND': {
          actions: [
            assign(({ context, event }) => {
              const messageId = generateId();
              const userMessage: ChatMessage = {
                id: messageId,
                type: 'user',
                content: event.message,
                timestamp: new Date(),
              };

              return {
                chat: {
                  ...context.chat,
                  messages: [...context.chat.messages, userMessage],
                  currentInput: '',
                },
              };
            }),
            // Send to chat actor
            sendTo('chatActor', ({ event }) => ({
              type: 'SEND_MESSAGE',
              message: event.message
            })),
          ],
        },

        'CHAT.MESSAGE.RECEIVED': {
          actions: [
            assign(({ context, event }) => ({
              chat: {
                ...context.chat,
                messages: [...context.chat.messages, event.message],
              },
            })),
          ],
        },

        'CHAT.STREAMING.START': {
          actions: [
            assign(({ context, event }) => ({
              chat: {
                ...context.chat,
                isStreaming: true,
                streamingMessageId: event.messageId,
              },
            })),
          ],
        },

        'CHAT.STREAMING.CHUNK': {
          actions: [
            assign(({ context, event }) => {
              const messages = context.chat.messages.map(msg =>
                msg.id === event.messageId
                  ? { ...msg, content: msg.content + event.content }
                  : msg
              );

              return {
                chat: {
                  ...context.chat,
                  messages,
                },
              };
            }),
          ],
        },

        'CHAT.STREAMING.END': {
          actions: [
            assign(({ context }) => ({
              chat: {
                ...context.chat,
                isStreaming: false,
                streamingMessageId: null,
              },
            })),
          ],
        },

        // History Events
        'HISTORY.UNDO': {
          guard: ({ context }) => context.history.undoStack.length > 0,
          actions: [
            assign(({ context }) => {
              const lastAction = context.history.undoStack[context.history.undoStack.length - 1];
              const undoStack = context.history.undoStack.slice(0, -1);
              const redoStack = [...context.history.redoStack, lastAction];

              return {
                history: {
                  ...context.history,
                  undoStack,
                  redoStack,
                },
              };
            }),
            // Execute the undo action
            ({ context }) => {
              const lastAction = context.history.undoStack[context.history.undoStack.length - 1];
              if (lastAction) {
                // This would be sent back to the machine
                return lastAction.undo();
              }
            },
          ],
        },

        'HISTORY.REDO': {
          guard: ({ context }) => context.history.redoStack.length > 0,
          actions: [
            assign(({ context }) => {
              const lastRedo = context.history.redoStack[context.history.redoStack.length - 1];
              const redoStack = context.history.redoStack.slice(0, -1);
              const undoStack = [...context.history.undoStack, lastRedo];

              return {
                history: {
                  ...context.history,
                  undoStack,
                  redoStack,
                },
              };
            }),
          ],
        },

        // UI Events
        'UI.MODAL.CONFIGURATION.OPEN': {
          actions: [
            assign(({ context, event }) => ({
              ui: {
                ...context.ui,
                modals: {
                  ...context.ui.modals,
                  configuration: {
                    isOpen: true,
                    nodeId: event.nodeId || null,
                  },
                },
              },
            })),
          ],
        },

        'UI.MODAL.CONFIGURATION.CLOSE': {
          actions: [
            assign(({ context }) => ({
              ui: {
                ...context.ui,
                modals: {
                  ...context.ui.modals,
                  configuration: {
                    isOpen: false,
                    nodeId: null,
                  },
                },
              },
            })),
          ],
        },

        'UI.NOTIFICATION.ADD': {
          actions: [
            assign(({ context, event }) => ({
              ui: {
                ...context.ui,
                notifications: [
                  ...context.ui.notifications,
                  {
                    id: generateId(),
                    timestamp: new Date(),
                    ...event.notification,
                  },
                ],
              },
            })),
          ],
        },

        // Settings Events
        'SETTINGS.UPDATE': {
          actions: [
            assign(({ context, event }) => ({
              globalSettings: {
                ...context.globalSettings,
                ...event.settings,
              },
            })),
          ],
        },
      },
    },
  },
});
