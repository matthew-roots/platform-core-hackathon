/**
 * Canvas Actor
 * Manages workflow canvas operations and React Flow integration
 */

import { fromCallback, fromPromise } from 'xstate';
import type { Node, Edge, Connection } from '@xyflow/react';
import type { GlobalEvent } from './types';
import type { NodeData } from '../../routes/canvas/lib/workflow-transformer';

export interface CanvasActorInput {
  onCanvasChange: (event: GlobalEvent) => void;
  getStepLibrary?: () => Promise<Array<{ id: string; name: string; schema: any }>>;
}

export interface CanvasActorEvent {
  type: 'NODES_CHANGED';
  changes: any[];
}

// Canvas utilities
export const canvasUtils = {
  /**
   * Apply React Flow node changes to our node array
   */
  applyNodeChanges: (nodes: Node<NodeData>[], changes: any[]): Node<NodeData>[] => {
    let updatedNodes = [...nodes];

    for (const change of changes) {
      switch (change.type) {
        case 'position':
          updatedNodes = updatedNodes.map(node =>
            node.id === change.id
              ? { ...node, position: change.position }
              : node
          );
          break;

        case 'select':
          updatedNodes = updatedNodes.map(node =>
            node.id === change.id
              ? { ...node, selected: change.selected }
              : node
          );
          break;

        case 'remove':
          updatedNodes = updatedNodes.filter(node => node.id !== change.id);
          break;

        case 'add':
          updatedNodes.push(change.item);
          break;

        case 'reset':
          updatedNodes = change.items || [];
          break;

        default:
          // Handle other change types
          break;
      }
    }

    return updatedNodes;
  },

  /**
   * Apply React Flow edge changes to our edge array
   */
  applyEdgeChanges: (edges: Edge[], changes: any[]): Edge[] => {
    let updatedEdges = [...edges];

    for (const change of changes) {
      switch (change.type) {
        case 'select':
          updatedEdges = updatedEdges.map(edge =>
            edge.id === change.id
              ? { ...edge, selected: change.selected }
              : edge
          );
          break;

        case 'remove':
          updatedEdges = updatedEdges.filter(edge => edge.id !== change.id);
          break;

        case 'add':
          updatedEdges.push(change.item);
          break;

        case 'reset':
          updatedEdges = change.items || [];
          break;

        default:
          break;
      }
    }

    return updatedEdges;
  },

  /**
   * Create a new connection/edge from React Flow connection object
   */
  createEdgeFromConnection: (connection: Connection): Edge => ({
    id: `edge-${connection.source}-${connection.target}`,
    source: connection.source!,
    target: connection.target!,
    sourceHandle: connection.sourceHandle,
    targetHandle: connection.targetHandle,
    type: 'default',
  }),

  /**
   * Validate if a connection is allowed
   */
  isValidConnection: (connection: Connection, nodes: Node<NodeData>[]): boolean => {
    // Basic validation
    if (!connection.source || !connection.target) return false;
    if (connection.source === connection.target) return false;

    // Check if nodes exist
    const sourceNode = nodes.find(n => n.id === connection.source);
    const targetNode = nodes.find(n => n.id === connection.target);

    if (!sourceNode || !targetNode) return false;

    // Add more specific validation based on node types if needed
    return true;
  },

  /**
   * Get selected elements from nodes and edges
   */
  getSelectedElements: (nodes: Node<NodeData>[], edges: Edge[]) => ({
    nodeIds: nodes.filter(node => node.selected).map(node => node.id),
    edgeIds: edges.filter(edge => edge.selected).map(edge => edge.id),
  }),

  /**
   * Generate a new node with proper defaults
   */
  createNode: (
    nodeType: string,
    position: { x: number; y: number },
    data?: Partial<NodeData>
  ): Node<NodeData> => ({
    id: `${nodeType}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: nodeType,
    position,
    data: {
      label: data?.label || nodeType,
      type: nodeType,
      config: {},
      ...data,
    },
  }),

  /**
   * Serialize canvas state for persistence
   */
  serializeCanvas: (nodes: Node<NodeData>[], edges: Edge[], viewport: any) => ({
    nodes: nodes.map(node => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: node.data,
    })),
    edges: edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      type: edge.type,
    })),
    viewport,
  }),

  /**
   * Deserialize canvas state from saved data
   */
  deserializeCanvas: (serializedData: any): { nodes: Node<NodeData>[]; edges: Edge[] } => ({
    nodes: serializedData.nodes || [],
    edges: serializedData.edges || [],
  }),

  /**
   * Find optimal position for a new node
   */
  findOptimalPosition: (
    existingNodes: Node<NodeData>[],
    suggestedPosition?: { x: number; y: number }
  ): { x: number; y: number } => {
    if (suggestedPosition) return suggestedPosition;

    // Smart positioning logic
    const nodeSpacing = 200;
    const gridSize = 3; // 3x3 grid per row

    // Find the next available position
    const occupiedPositions = new Set(
      existingNodes.map(node => `${Math.round(node.position.x / nodeSpacing)},${Math.round(node.position.y / nodeSpacing)}`)
    );

    let row = 0;
    let col = 0;

    while (occupiedPositions.has(`${col},${row}`)) {
      col++;
      if (col >= gridSize) {
        col = 0;
        row++;
      }
    }

    return {
      x: col * nodeSpacing + 100,
      y: row * nodeSpacing + 100,
    };
  },

  /**
   * Get workflow DSL representation
   */
  generateWorkflowDSL: (nodes: Node<NodeData>[], edges: Edge[], globalSettings: any) => {
    // Convert canvas state to workflow DSL
    const steps = nodes.reduce((acc, node) => {
      acc[node.id] = {
        type: node.data.type,
        config: node.data.config || {},
        position: node.position,
      };
      return acc;
    }, {} as any);

    const connections = edges.map(edge => ({
      from: edge.source,
      to: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
    }));

    return {
      version: globalSettings.version || '1.0.0',
      namespace: globalSettings.namespace || 'default',
      name: globalSettings.name || 'Untitled Workflow',
      steps,
      connections,
      output: globalSettings.output || {},
    };
  },
};

// Canvas service for loading step library
export const loadStepLibraryService = fromPromise(async ({ input }: { input: CanvasActorInput }) => {
  if (input.getStepLibrary) {
    return await input.getStepLibrary();
  }

  // Fallback step library
  return [
    { id: 'input', name: 'Input', schema: { type: 'object' } },
    { id: 'output', name: 'Output', schema: { type: 'object' } },
    { id: 'transform', name: 'Transform', schema: { type: 'object' } },
    { id: 'condition', name: 'Condition', schema: { type: 'object' } },
    { id: 'http', name: 'HTTP Request', schema: { type: 'object' } },
  ];
});

// Canvas change service for handling React Flow updates
export const canvasChangeService = fromCallback(({ input, sendBack }: {
  input: CanvasActorInput;
  sendBack: (event: any) => void;
}) => {
  // This service would be used to listen for React Flow changes
  // and translate them back to global events

  const handleCanvasChange = (event: GlobalEvent) => {
    input.onCanvasChange(event);
  };

  // Return cleanup function
  return () => {
    // Any cleanup needed
  };
});

// Validation service for workflow structure
export const validateWorkflowService = fromPromise(async ({
  input
}: {
  input: {
    nodes: Node<NodeData>[];
    edges: Edge[];
    globalSettings: any;
  }
}) => {
  const { nodes, edges, globalSettings } = input;

  const errors: string[] = [];
  const warnings: string[] = [];

  // Validate workflow structure
  if (nodes.length === 0) {
    errors.push('Workflow must contain at least one step');
  }

  // Check for disconnected nodes
  const connectedNodeIds = new Set();
  edges.forEach(edge => {
    connectedNodeIds.add(edge.source);
    connectedNodeIds.add(edge.target);
  });

  const disconnectedNodes = nodes.filter(node => !connectedNodeIds.has(node.id));
  if (disconnectedNodes.length > 1) {
    warnings.push(`${disconnectedNodes.length} disconnected nodes found`);
  }

  // Validate node configurations
  for (const node of nodes) {
    if (!node.data.type) {
      errors.push(`Node ${node.id} is missing type information`);
    }

    // Add more specific validation based on node types
  }

  // Check for cycles (basic implementation)
  const hasCycles = detectCycles(nodes, edges);
  if (hasCycles) {
    warnings.push('Potential cycles detected in workflow');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    nodeCount: nodes.length,
    edgeCount: edges.length,
  };
});

// Helper function to detect cycles
function detectCycles(nodes: Node<NodeData>[], edges: Edge[]): boolean {
  const adjList = new Map<string, string[]>();

  // Build adjacency list
  nodes.forEach(node => adjList.set(node.id, []));
  edges.forEach(edge => {
    const list = adjList.get(edge.source) || [];
    list.push(edge.target);
    adjList.set(edge.source, list);
  });

  const visited = new Set<string>();
  const recStack = new Set<string>();

  const dfs = (nodeId: string): boolean => {
    visited.add(nodeId);
    recStack.add(nodeId);

    const neighbors = adjList.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (dfs(neighbor)) return true;
      } else if (recStack.has(neighbor)) {
        return true;
      }
    }

    recStack.delete(nodeId);
    return false;
  };

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      if (dfs(node.id)) return true;
    }
  }

  return false;
}
