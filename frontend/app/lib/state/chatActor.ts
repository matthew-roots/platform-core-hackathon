/**
 * Chat Actor
 * Handles AI chat interactions, tool calling, and streaming responses
 */

import { fromCallback, fromPromise } from 'xstate';
import type { GlobalEvent, ChatMessage, ToolCall } from './types';
import type { Node, Edge } from '@xyflow/react';
import type { NodeData } from '../../routes/canvas/lib/workflow-transformer';

export interface ChatActorInput {
  sessionId: string;
  organizationId: string;
  userId: string;
  apiKey: string;
  onMessage: (message: ChatMessage) => void;
  onToolCall: (toolCall: ToolCall) => void;
  onStreamChunk: (messageId: string, content: string) => void;
  onStreamStart: (messageId: string) => void;
  onStreamEnd: (messageId: string) => void;
  onConnectionStatusChange: (status: 'disconnected' | 'connecting' | 'connected' | 'error') => void;
  getCurrentContext: () => {
    nodes: Node<NodeData>[];
    edges: Edge[];
    selectedNodeIds: string[];
    selectedEdgeIds: string[];
    workflowId: string | null;
  };
}

export interface ChatActorEvent {
  type: 'SEND_MESSAGE';
  message: string;
}

// Tool definitions for the AI
export const workflowCanvasTools = [
  {
    name: 'workflowCanvas',
    description: 'Tool for manipulating the workflow canvas',
    parameters: {
      action: 'addNode',
      data: {
        type: 'string',
        description: 'The type of node to add',
      },
    },
  },
];

// Chat utilities
export const chatUtils = {
  /**
   * Create a streaming message placeholder
   */
  createStreamingMessage: (messageId: string): ChatMessage => ({
    id: messageId,
    type: 'assistant',
    content: '',
    timestamp: new Date(),
    metadata: { streaming: true },
  }),

  /**
   * Build context for AI from current application state
   */
  buildAIContext: (context: {
    nodes: Node<NodeData>[];
    edges: Edge[];
    selectedNodeIds: string[];
    selectedEdgeIds: string[];
    workflowId: string | null;
  }) => {
    const serializedWorkflow = {
      nodes: context.nodes.map(node => ({
        id: node.id,
        type: node.type,
        position: node.position,
        data: node.data,
        selected: context.selectedNodeIds.includes(node.id),
      })),
      edges: context.edges.map(edge => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
        selected: context.selectedEdgeIds.includes(edge.id),
      })),
      selectedElements: {
        nodeIds: context.selectedNodeIds,
        edgeIds: context.selectedEdgeIds,
      },
    };

    return {
      currentWorkflow: context.workflowId ? {
        id: context.workflowId,
        specification: serializedWorkflow,
        nodeCount: context.nodes.length,
        edgeCount: context.edges.length,
      } : null,
      hasSelection: context.selectedNodeIds.length > 0 || context.selectedEdgeIds.length > 0,
    };
  },

  /**
   * Execute tool calls and generate global events
   */
  executeToolCall: (toolCall: ToolCall, context: any): GlobalEvent[] => {
    const events: GlobalEvent[] = [];

    try {
      const args = JSON.parse(toolCall.function.arguments);

      switch (toolCall.function.name) {
        case 'workflowCanvas':
          events.push(...chatUtils.executeCanvasToolCall(args));
          break;

        default:
          console.warn(`Unknown tool call: ${toolCall.function.name}`);
          break;
      }
    } catch (error) {
      console.error('Error executing tool call:', error);
    }

    return events;
  },

  /**
   * Execute canvas-specific tool calls
   */
  executeCanvasToolCall: (args: any): GlobalEvent[] => {
    const events: GlobalEvent[] = [];

    switch (args.action) {
      case 'addNode':
        events.push({
          type: 'AI.CANVAS.NODE.ADD',
          nodeData: {
            type: args.data.type || args.nodeType || 'transform',
            position: args.data.position,
            data: {
              label: args.data.label || args.data.type || 'New Node',
              config: args.data.config || {},
              ...args.data,
            },
          },
        });
        break;

      case 'updateNode':
        if (args.nodeId && args.data) {
          events.push({
            type: 'AI.CANVAS.NODE.UPDATE',
            nodeId: args.nodeId,
            data: args.data,
          });
        }
        break;

      case 'deleteNode':
        if (args.nodeIds) {
          events.push({
            type: 'AI.CANVAS.NODE.DELETE',
            nodeIds: Array.isArray(args.nodeIds) ? args.nodeIds : [args.nodeIds],
          });
        }
        break;

      case 'connectNodes':
        if (args.sourceId && args.targetId) {
          events.push({
            type: 'AI.CANVAS.EDGE.ADD',
            sourceId: args.sourceId,
            targetId: args.targetId,
            sourceHandle: args.sourceHandle,
            targetHandle: args.targetHandle,
          });
        }
        break;

      case 'generateWorkflow':
        // Handle complex workflow generation
        if (args.specification) {
          events.push(...chatUtils.generateWorkflowFromSpec(args.specification));
        }
        break;

      default:
        console.warn(`Unknown canvas action: ${args.action}`);
        break;
    }

    return events;
  },

  /**
   * Generate workflow from AI specification
   */
  generateWorkflowFromSpec: (specification: any): GlobalEvent[] => {
    const events: GlobalEvent[] = [];

    // Clear existing workflow
    events.push({ type: 'CANVAS.CLEAR' });

    // Add nodes from specification
    if (specification.nodes) {
      specification.nodes.forEach((nodeSpec: any) => {
        events.push({
          type: 'AI.CANVAS.NODE.ADD',
          nodeData: {
            type: nodeSpec.type,
            position: nodeSpec.position || { x: 0, y: 0 },
            data: {
              label: nodeSpec.label || nodeSpec.type,
              config: nodeSpec.config || {},
              ...nodeSpec.data,
            },
          },
        });
      });
    }

    // Add edges from specification
    if (specification.edges) {
      specification.edges.forEach((edgeSpec: any) => {
        events.push({
          type: 'AI.CANVAS.EDGE.ADD',
          sourceId: edgeSpec.source,
          targetId: edgeSpec.target,
          sourceHandle: edgeSpec.sourceHandle,
          targetHandle: edgeSpec.targetHandle,
        });
      });
    }

    return events;
  },

  /**
   * Format system prompt for AI
   */
  formatSystemPrompt: (context: any): string => {
    return `You are an AI assistant specialized in helping users build insurance workflow automation systems. You have access to a visual workflow canvas with nodes and edges.

Current Context:
- Workflow has ${context.currentWorkflow?.nodeCount || 0} nodes and ${context.currentWorkflow?.edgeCount || 0} edges
- Selected elements: ${context.hasSelection ? 'Yes' : 'None'}

You can help users by:
1. Adding new workflow steps/nodes
2. Connecting workflow steps
3. Modifying existing workflow configurations
4. Generating complete workflows from descriptions
5. Explaining workflow concepts and insurance processes

Available Node Types:
- input: Data input points
- output: Data output points  
- transform: Data transformation steps
- condition: Conditional logic branches
- http: HTTP API requests
- approval: Manual approval steps
- notification: Send notifications
- ocr: Document text extraction
- extraction: AI-powered data extraction

When creating workflows, consider:
- Insurance industry best practices
- Compliance requirements
- Error handling and validation
- Human-in-the-loop approvals where needed

Use the workflowCanvas tool to make changes to the visual workflow.`;
  },

  /**
   * Validate tool call arguments
   */
  validateToolCall: (toolCall: ToolCall): { isValid: boolean; error?: string } => {
    try {
      const args = JSON.parse(toolCall.function.arguments);

      switch (toolCall.function.name) {
        case 'workflowCanvas':
          if (!args.action) {
            return { isValid: false, error: 'Missing required "action" parameter' };
          }

          switch (args.action) {
            case 'addNode':
              if (!args.data?.type && !args.nodeType) {
                return { isValid: false, error: 'Missing node type for addNode action' };
              }
              break;

            case 'updateNode':
              if (!args.nodeId) {
                return { isValid: false, error: 'Missing nodeId for updateNode action' };
              }
              break;

            case 'connectNodes':
              if (!args.sourceId || !args.targetId) {
                return { isValid: false, error: 'Missing sourceId or targetId for connectNodes action' };
              }
              break;
          }
          break;

        default:
          return { isValid: false, error: `Unknown tool: ${toolCall.function.name}` };
      }

      return { isValid: true };
    } catch (error) {
      return { isValid: false, error: 'Invalid JSON in tool call arguments' };
    }
  },
};

// Streaming service for handling WebSocket/SSE connections
export const chatStreamingService = fromCallback(({
  input,
  sendBack
}: {
  input: ChatActorInput;
  sendBack: (event: any) => void;
}) => {
  let ws: WebSocket | null = null;
  let reconnectTimeout: NodeJS.Timeout | null = null;
  let isConnecting = false;

  const connect = () => {
    if (isConnecting || (ws && ws.readyState === WebSocket.OPEN)) {
      return;
    }

    isConnecting = true;
    input.onConnectionStatusChange('connecting');

    try {
      // Connect to the enhanced intelligence service WebSocket with tool calling support
      const wsUrl = `/intelligence/websocket/enhanced-stream?api_key=${input.apiKey}&organization_id=${input.organizationId}&user_id=${input.userId}&session_id=${input.sessionId}`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        isConnecting = false;
        input.onConnectionStatusChange('connected');

        if (reconnectTimeout) {
          clearTimeout(reconnectTimeout);
          reconnectTimeout = null;
        }
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          switch (data.type) {
            case 'status':
              // Handle status updates from enhanced service
              console.log('Status:', data.content);
              break;

            case 'message':
              // Handle direct AI messages
              input.onStreamChunk(Date.now().toString(), data.content);
              input.onStreamEnd(Date.now().toString());
              break;

            case 'tool_call':
              // Handle tool call notifications
              console.log('Tool call:', data.content, data.metadata);
              if (data.metadata) {
                input.onToolCall({
                  id: `tool_${Date.now()}`,
                  type: 'function',
                  function: {
                    name: data.metadata.tool || 'workflowCanvas',
                    arguments: JSON.stringify(data.metadata.parameters || {}),
                  },
                });
              }
              break;

            case 'tool_result':
              // Handle tool execution results
              console.log('Tool result:', data.content, data.metadata);
              if (data.metadata?.success && data.metadata?.data) {
                // Generate global events based on tool result
                const events = chatUtils.executeToolCall({
                  id: `result_${Date.now()}`,
                  type: 'function',
                  function: {
                    name: 'workflowCanvas',
                    arguments: JSON.stringify({
                      action: data.metadata.action,
                      ...data.metadata.data,
                    }),
                  },
                }, null);

                // Send events to global state
                events.forEach(event => sendBack(event));
              }
              break;

            case 'error':
              console.error('Chat error:', data.error || data.content);
              break;

            default:
              console.log('Unknown message type:', data.type, data);
              break;
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        input.onConnectionStatusChange('error');
        isConnecting = false;
      };

      ws.onclose = () => {
        isConnecting = false;
        input.onConnectionStatusChange('disconnected');

        // Attempt to reconnect after a delay
        if (!reconnectTimeout) {
          reconnectTimeout = setTimeout(() => {
            connect();
          }, 3000);
        }
      };
    } catch (error) {
      console.error('Error creating WebSocket connection:', error);
      input.onConnectionStatusChange('error');
      isConnecting = false;
    }
  };

  const sendMessage = (message: string) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      const context = input.getCurrentContext();
      const aiContext = chatUtils.buildAIContext(context);

      const requestData = {
        session_id: input.sessionId,
        organization_id: input.organizationId,
        user_id: input.userId,
        message,
        conversation_step: 'user_input',
        context: {
          currentWorkflow: aiContext.currentWorkflow,
          selectedElements: context.selectedNodeIds.length > 0 || context.selectedEdgeIds.length > 0 ? {
            nodeIds: context.selectedNodeIds,
            edgeIds: context.selectedEdgeIds,
          } : undefined,
        },
      };

      ws.send(JSON.stringify(requestData));
    } else {
      console.error('WebSocket not connected');
    }
  };

  // Set up the connection
  connect();

  // Listen for messages to send
  sendBack({ type: 'READY' });

  // Return cleanup function
  return () => {
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout);
      reconnectTimeout = null;
    }

    if (ws) {
      ws.close();
      ws = null;
    }
  };
});

// Message processing service
export const messageProcessingService = fromPromise(async ({
  input
}: {
  input: {
    message: string;
    context: any;
    sessionId: string;
    organizationId: string;
    userId: string;
  };
}) => {
  // This would integrate with your existing intelligence service
  // For now, return a mock response
  return {
    response: `I received your message: "${input.message}". I can help you build workflows on the canvas.`,
    toolCalls: [],
    metadata: {
      processingTime: Date.now(),
    },
  };
});
