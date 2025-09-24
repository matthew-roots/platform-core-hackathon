import { createMachine, assign } from 'xstate';
import type { Node, Edge } from '@xyflow/react';
import type { WorkflowContext, GlobalSettings, NodeData } from '../lib/workflow-transformer';
import { getNodeDefinition } from '../lib/nodeRegistry';

// Events
export type WorkflowEvent =
  | { type: 'NODE.ADD'; nodeType: string }
  | { type: 'NODE.SELECT'; nodeId: string }
  | { type: 'NODE.DESELECT' }
  | { type: 'CONFIG.SAVE'; nodeId: string; config: any }
  | { type: 'CONFIG.UPDATE'; nodeId: string; config: any }
  | { type: 'GLOBAL_SETTINGS.SAVE'; settings: GlobalSettings }
  | { type: 'NODES.UPDATE'; nodes: Node<NodeData>[] }
  | { type: 'EDGES.UPDATE'; edges: Edge[] }
  | { type: 'CANVAS.CLEAR' };

// Generate unique ID for nodes
function generateNodeId(): string {
  return `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export const workflowMachine = createMachine({
  id: 'workflow',
  types: {} as {
    context: WorkflowContext;
    events: WorkflowEvent;
  },
  initial: 'idle',
  context: {
    nodes: [],
    edges: [],
    latestNodeId: null,
    selectedNodeId: null,
    globalSettings: {
      name: '',
      version: '1.0.0',
      namespace: 'default',
      output: {}
    }
  },
  states: {
    idle: {
      on: {
        'NODE.ADD': {
          actions: assign(({ context, event }) => {
            const nodeDefinition = getNodeDefinition(event.nodeType);
            if (!nodeDefinition) return context;

            const nodeId = generateNodeId();
            const stepName = event.nodeType.split('/').pop()?.split('@')[0] || nodeId;

            // Calculate position
            let xPosition = 100;
            if (context.latestNodeId) {
              const latestNode = context.nodes.find(n => n.id === context.latestNodeId);
              if (latestNode) {
                xPosition = latestNode.position.x + 250;
              }
            }

            const newNode: Node<NodeData> = {
              id: nodeId,
              type: 'custom',
              position: { x: xPosition, y: 100 },
              data: {
                label: stepName,
                type: event.nodeType,
                config: {
                  input: {},
                  output: {},
                  properties: {},
                  cases: nodeDefinition.controlFlow === 'switch' ? [
                    { name: 'default', condition: 'true' }
                  ] : nodeDefinition.controlFlow === 'if' ? [
                    { name: 'true', condition: 'true' },
                    { name: 'false', condition: 'false' }
                  ] : undefined
                }
              }
            };

            const newNodes = [...context.nodes, newNode];
            const newEdges = [...context.edges];

            // Connect to the latest node if it exists
            if (context.latestNodeId) {
              const edge: Edge = {
                id: `${context.latestNodeId}-${nodeId}`,
                source: context.latestNodeId,
                target: nodeId,
                type: 'default'
              };
              newEdges.push(edge);
            }

            return {
              ...context,
              nodes: newNodes,
              edges: newEdges,
              latestNodeId: nodeId
            };
          })
        },
        'NODE.SELECT': {
          actions: assign(({ context, event }) => ({
            ...context,
            selectedNodeId: event.nodeId
          }))
        },
        'NODE.DESELECT': {
          actions: assign(({ context }) => ({
            ...context,
            selectedNodeId: null
          }))
        },
        'CONFIG.SAVE': {
          actions: assign(({ context, event }) => {
            const updatedNodes = context.nodes.map(node => {
              if (node.id === event.nodeId) {
                return {
                  ...node,
                  data: {
                    ...node.data,
                    config: event.config
                  }
                };
              }
              return node;
            });

            return {
              ...context,
              nodes: updatedNodes
            };
          })
        },
        'CONFIG.UPDATE': {
          actions: assign(({ context, event }) => {
            const updatedNodes = context.nodes.map(node => {
              if (node.id === event.nodeId) {
                return {
                  ...node,
                  data: {
                    ...node.data,
                    config: event.config
                  }
                };
              }
              return node;
            });

            return {
              ...context,
              nodes: updatedNodes
            };
          })
        },
        'GLOBAL_SETTINGS.SAVE': {
          actions: assign(({ context, event }) => ({
            ...context,
            globalSettings: event.settings
          }))
        },
        'NODES.UPDATE': {
          actions: assign(({ context, event }) => ({
            ...context,
            nodes: event.nodes
          }))
        },
        'EDGES.UPDATE': {
          actions: assign(({ context, event }) => ({
            ...context,
            edges: event.edges
          }))
        },
        'CANVAS.CLEAR': {
          actions: assign(({ context }) => ({
            ...context,
            nodes: [],
            edges: [],
            latestNodeId: null,
            selectedNodeId: null
          }))
        }
      }
    }
  }
});
