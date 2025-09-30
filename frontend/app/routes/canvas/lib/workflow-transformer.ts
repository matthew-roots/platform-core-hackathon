import type { Node, Edge } from '@xyflow/react';
import { nodeRegistry, reverseNodeTypeMapping } from './nodeRegistry';

export interface NodeData extends Record<string, unknown> {
  label?: string;
  type: string;
  technicalType?: string;
  config?: {
    input?: Record<string, any>;
    output?: Record<string, any>;
    properties?: Record<string, any>;
    cases?: Array<{ name: string; condition: string }>;
  };
}

export interface WorkflowContext {
  nodes: Node<NodeData>[];
  edges: Edge[];
  latestNodeId: string | null;
  selectedNodeId: string | null;
}

export interface ServerlessWorkflowDSL {
  workflow: {
    document: {
      dsl: string;
      namespace: string;
      name: string;
      version: string;
    };
    output?: Record<string, any>;
    do: Array<Record<string, any>>;
  };
}

/**
 * Serializes the XState context into a Serverless Workflow DSL object
 */
export function serialize(context: WorkflowContext): ServerlessWorkflowDSL {
  const { nodes, edges } = context;

  const dsl: ServerlessWorkflowDSL = {
    workflow: {
      document: {
        dsl: '1.0.0',
        namespace: 'default',
        name: 'FNOL',
        version: '1.0.0',
      },
      do: []
    }
  };

  // Build execution flow starting from nodes without incoming edges
  const nodeMap = new Map(nodes.map(node => [node.id, node]));
  const edgeMap = new Map<string, Edge[]>();

  // Group edges by source node
  edges.forEach(edge => {
    if (!edgeMap.has(edge.source)) {
      edgeMap.set(edge.source, []);
    }
    edgeMap.get(edge.source)!.push(edge);
  });

  // Find starting nodes (no incoming edges), excluding trigger nodes from DSL
  const incomingEdges = new Set(edges.map(e => e.target));
  
  // Find all trigger nodes
  const triggerNodes = new Set<string>();
  nodes.forEach(node => {
    const typeToCheck = node.data.technicalType || node.data.type;
    const displayName = reverseNodeTypeMapping[typeToCheck] || node.data.type;
    const nodeDefinition = nodeRegistry[displayName];
    if (nodeDefinition?.category === 'trigger') {
      triggerNodes.add(node.id);
    }
  });

  // Find edges that come FROM trigger nodes
  const edgesFromTriggers = new Set<string>();
  edges.forEach(edge => {
    if (triggerNodes.has(edge.source)) {
      edgesFromTriggers.add(edge.target);
    }
  });

  const startingNodes = nodes.filter(node => {
    const typeToCheck = node.data.technicalType || node.data.type;
    const displayName = reverseNodeTypeMapping[typeToCheck] || node.data.type;
    const nodeDefinition = nodeRegistry[displayName];
    const isTriggerNode = nodeDefinition?.category === 'trigger';
    const hasNonTriggerIncomingEdge = incomingEdges.has(node.id) && !edgesFromTriggers.has(node.id);
    return !isTriggerNode && !hasNonTriggerIncomingEdge;
  });

  // Process nodes in execution order
  const processed = new Set<string>();
  const processNode = (nodeId: string): any => {
    if (processed.has(nodeId)) return null;
    processed.add(nodeId);

    const node = nodeMap.get(nodeId);
    if (!node) return null;

    const typeToCheck = node.data.technicalType || node.data.type;
    const displayName = reverseNodeTypeMapping[typeToCheck] || node.data.type;
    const nodeDefinition = nodeRegistry[displayName];
    if (!nodeDefinition) return null;

    if (nodeDefinition.category === 'trigger') return null;

    const stepName = node.data.label || node.id;
    const nodeConfig = node.data.config || {};

    if (nodeDefinition.controlFlow === 'switch') {
      // Handle conditional switch
      const switchCases: any[] = [];
      const outgoingEdges = edgeMap.get(nodeId) || [];

      outgoingEdges.forEach(edge => {
        const caseConfig = (nodeConfig.cases || []).find((c: any) => c.name === edge.sourceHandle) || { condition: 'true' };
        const caseName = edge.sourceHandle || 'default';
        switchCases.push({
          [caseName]: {
            when: caseConfig.condition || 'true',
            then: edge.target
          }
        });
      });

      const step: Record<string, any> = {};
      step[stepName] = {
        switch: switchCases
      };
      return step;
    } else if (nodeDefinition.controlFlow === 'if') {
      const outgoingEdges = edgeMap.get(nodeId) || [];
      const inputConfig = nodeConfig.input || {};

      const conditionExpression = `${inputConfig.leftOperand || ''} ${inputConfig.operator === 'equals' ? '==' : '!='} ${inputConfig.rightOperand || ''}`;

      const trueBranch = outgoingEdges.find(edge => edge.sourceHandle === 'true');
      const falseBranch = outgoingEdges.find(edge => edge.sourceHandle === 'false');

      const step: Record<string, any> = {};
      step[stepName] = {
        if: conditionExpression,
        then: trueBranch ? trueBranch.target : null,
        else: falseBranch ? falseBranch.target : null
      };
      return step;
    } else {
      const step: Record<string, any> = {};
      step[stepName] = {
        call: node.data.technicalType || node.data.type,
        with: nodeConfig.input || {},
      };

      if (nodeConfig.output) {
        step[stepName].export = {
          as: nodeConfig.output
        };
      }

      step[stepName].metadata = {
        type: 'module'
      };

      // Add next step reference
      const outgoingEdges = edgeMap.get(nodeId) || [];
      if (outgoingEdges.length === 1) {
        const nextNode = nodeMap.get(outgoingEdges[0].target);
        if (nextNode) {
          step[stepName].then = nextNode.data.label || nextNode.id;
        }
      }

      return step;
    }
  };

  // Process all nodes starting from the beginning
  const visitedInOrder: string[] = [];
  const visit = (nodeId: string) => {
    if (visitedInOrder.includes(nodeId)) return;
    visitedInOrder.push(nodeId);

    const outgoingEdges = edgeMap.get(nodeId) || [];
    outgoingEdges.forEach(edge => visit(edge.target));
  };

  startingNodes.forEach(node => visit(node.id));

  // Build the do array in execution order
  visitedInOrder.forEach(nodeId => {
    const step = processNode(nodeId);
    if (step) {
      dsl.workflow.do.push(step);
    }
  });

  return dsl;
}

/**
 * Deserializes a Serverless Workflow DSL object into XState context
 */
export function deserialize(dsl: ServerlessWorkflowDSL): Partial<WorkflowContext> {
  const nodes: Node<NodeData>[] = [];
  const edges: Edge[] = [];

  let yPosition = 100;
  const nodePositions = new Map<string, { x: number; y: number }>();
  let currentX = 100;

  // Process each step in the do array
  dsl.workflow.do.forEach((stepObj: any, index: number) => {
    const stepName = Object.keys(stepObj)[0];
    const stepDef = stepObj[stepName];

    const position = { x: currentX, y: yPosition };
    nodePositions.set(stepName, position);
    currentX += 250; // Space nodes horizontally

    if (stepDef.switch) {
      // Handle switch node
      const node: Node<NodeData> = {
        id: stepName,
        type: 'custom',
        position,
        data: {
          label: stepName,
          type: 'control/conditional_switch@1.0.0',
          config: {
            cases: stepDef.switch.map((caseObj: any) => {
              const caseName = Object.keys(caseObj)[0];
              const caseDef = caseObj[caseName];
              return {
                name: caseName,
                condition: caseDef.when
              };
            })
          }
        }
      };
      nodes.push(node);

      // Create edges for switch cases
      stepDef.switch.forEach((caseObj: any) => {
        const caseName = Object.keys(caseObj)[0];
        const caseDef = caseObj[caseName];
        if (caseDef.then) {
          edges.push({
            id: `${stepName}-${caseDef.then}`,
            source: stepName,
            target: caseDef.then,
            sourceHandle: caseName,
            type: 'default'
          });
        }
      });
    } else if (stepDef.if) {
      // Handle if node
      const node: Node<NodeData> = {
        id: stepName,
        type: 'custom',
        position,
        data: {
          label: stepName,
          type: 'control/if@1.0.0',
          config: {
            input: {
              // Parse the condition expression back into components
              // This is a simplified parser - you may want to make this more robust
              leftOperand: '',
              operator: 'equals',
              rightOperand: ''
            },
            cases: [
              { name: 'true', condition: 'true' },
              { name: 'false', condition: 'false' }
            ]
          }
        }
      };
      nodes.push(node);

      // Create edges for if branches
      if (stepDef.then) {
        edges.push({
          id: `${stepName}-${stepDef.then}`,
          source: stepName,
          target: stepDef.then,
          sourceHandle: 'true',
          type: 'default'
        });
      }
      if (stepDef.else) {
        edges.push({
          id: `${stepName}-${stepDef.else}`,
          source: stepName,
          target: stepDef.else,
          sourceHandle: 'false',
          type: 'default'
        });
      }
    } else if (stepDef.call) {
      // Handle regular step
      const node: Node<NodeData> = {
        id: stepName,
        type: 'custom',
        position,
        data: {
          label: stepName,
          type: stepDef.call,
          config: {
            input: stepDef.with || {},
            output: stepDef.export?.as || {}
          }
        }
      };
      nodes.push(node);

      // Create edge to next step
      if (stepDef.then) {
        edges.push({
          id: `${stepName}-${stepDef.then}`,
          source: stepName,
          target: stepDef.then,
          type: 'default'
        });
      }
    }
  });

  return {
    nodes,
    edges,
    latestNodeId: nodes.length > 0 ? nodes[nodes.length - 1].id : null,
    selectedNodeId: null
  };
}
