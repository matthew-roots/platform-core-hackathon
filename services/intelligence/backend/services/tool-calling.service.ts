/**
 * Tool Calling Service for Vercel AI SDK Integration
 * Handles structured tool calls from AI to manipulate workflow canvas
 */

import { tool } from 'ai';
import { z } from 'zod';
import log from 'encore.dev/log';

// Zod schemas for tool validation
const nodePositionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

const nodeDataSchema = z.object({
  label: z.string().optional(),
  config: z.record(z.any()).optional(),
  properties: z.record(z.any()).optional(),
}).passthrough();

const addNodeSchema = z.object({
  type: z.string().describe('The type of node to add (e.g., "input", "transform", "output", "condition", "http", "approval", "notification", "ocr", "extraction")'),
  position: nodePositionSchema.optional().describe('The position where to place the node'),
  data: nodeDataSchema.optional().describe('Additional data and configuration for the node'),
});

const updateNodeSchema = z.object({
  nodeId: z.string().describe('The unique ID of the node to update'),
  data: nodeDataSchema.describe('The new data to merge into the node'),
});

const deleteNodesSchema = z.object({
  nodeIds: z.array(z.string()).describe('Array of node IDs to delete'),
});

const connectNodesSchema = z.object({
  sourceId: z.string().describe('The ID of the source node'),
  targetId: z.string().describe('The ID of the target node'),
  sourceHandle: z.string().optional().describe('The specific output handle on the source node'),
  targetHandle: z.string().optional().describe('The specific input handle on the target node'),
});

const deleteEdgesSchema = z.object({
  edgeIds: z.array(z.string()).describe('Array of edge IDs to delete'),
});

const generateWorkflowSchema = z.object({
  specification: z.object({
    name: z.string().describe('The name of the workflow'),
    description: z.string().optional().describe('Description of what the workflow does'),
    nodes: z.array(z.object({
      type: z.string(),
      label: z.string().optional(),
      position: nodePositionSchema.optional(),
      config: z.record(z.any()).optional(),
    })).describe('Array of nodes to create'),
    connections: z.array(z.object({
      from: z.string().describe('Source node identifier'),
      to: z.string().describe('Target node identifier'),
    })).optional().describe('Array of connections between nodes'),
  }).describe('Complete workflow specification'),
});

const validateWorkflowSchema = z.object({
  nodes: z.array(z.object({
    id: z.string(),
    type: z.string(),
    data: z.record(z.any()),
  })),
  edges: z.array(z.object({
    id: z.string(),
    source: z.string(),
    target: z.string(),
  })),
});

// Tool definitions using Vercel AI SDK
export const workflowCanvasTool = tool({
  description: `Manipulate the workflow canvas by adding, updating, deleting, or connecting workflow nodes. 
  This tool is your primary way to help users build insurance automation workflows.
  
  Available node types:
  - input: Data input points for workflow triggers
  - output: Data output points for workflow results
  - transform: Data transformation and processing steps
  - condition: Conditional logic and branching
  - http: HTTP API requests to external systems
  - approval: Manual approval steps requiring human intervention
  - notification: Send notifications via email, SMS, or other channels
  - ocr: Optical Character Recognition for document processing
  - extraction: AI-powered data extraction from documents
  - validation: Data validation and quality checks
  - enrichment: Data enrichment from external sources
  
  Best practices:
  - Always provide meaningful labels for nodes
  - Consider error handling and validation steps
  - Include approval steps for critical decisions
  - Use proper positioning to create readable workflows`,
  parameters: z.discriminatedUnion('action', [
    z.object({
      action: z.literal('addNode'),
      ...addNodeSchema.shape,
    }),
    z.object({
      action: z.literal('updateNode'),
      ...updateNodeSchema.shape,
    }),
    z.object({
      action: z.literal('deleteNodes'),
      ...deleteNodesSchema.shape,
    }),
    z.object({
      action: z.literal('connectNodes'),
      ...connectNodesSchema.shape,
    }),
    z.object({
      action: z.literal('deleteEdges'),
      ...deleteEdgesSchema.shape,
    }),
    z.object({
      action: z.literal('generateWorkflow'),
      ...generateWorkflowSchema.shape,
    }),
    z.object({
      action: z.literal('validateWorkflow'),
      ...validateWorkflowSchema.shape,
    }),
  ]),
  execute: async (params) => {
    try {
      log.info('Executing workflow canvas tool', { action: params.action });

      switch (params.action) {
        case 'addNode':
          return handleAddNode(params);
        case 'updateNode':
          return handleUpdateNode(params);
        case 'deleteNodes':
          return handleDeleteNodes(params);
        case 'connectNodes':
          return handleConnectNodes(params);
        case 'deleteEdges':
          return handleDeleteEdges(params);
        case 'generateWorkflow':
          return handleGenerateWorkflow(params);
        case 'validateWorkflow':
          return handleValidateWorkflow(params);
        default:
          throw new Error(`Unknown action: ${(params as any).action}`);
      }
    } catch (error) {
      log.error('Tool execution failed', { error: error instanceof Error ? error.message : String(error) });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        message: 'I encountered an error while trying to modify the workflow. Please try again.',
      };
    }
  },
});

// Tool execution handlers
async function handleAddNode(params: z.infer<typeof addNodeSchema> & { action: 'addNode' }) {
  const nodeId = `${params.type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  const result = {
    success: true,
    action: 'addNode',
    data: {
      nodeId,
      type: params.type,
      position: params.position || { x: 100, y: 100 },
      data: {
        label: params.data?.label || params.type,
        type: params.type,
        config: params.data?.config || {},
        ...params.data,
      },
    },
    message: `Added ${params.type} node to the workflow.`,
  };

  log.info('Node added successfully', result);
  return result;
}

async function handleUpdateNode(params: z.infer<typeof updateNodeSchema> & { action: 'updateNode' }) {
  const result = {
    success: true,
    action: 'updateNode',
    data: {
      nodeId: params.nodeId,
      updates: params.data,
    },
    message: `Updated node ${params.nodeId}.`,
  };

  log.info('Node updated successfully', result);
  return result;
}

async function handleDeleteNodes(params: z.infer<typeof deleteNodesSchema> & { action: 'deleteNodes' }) {
  const result = {
    success: true,
    action: 'deleteNodes',
    data: {
      nodeIds: params.nodeIds,
    },
    message: `Deleted ${params.nodeIds.length} node(s) from the workflow.`,
  };

  log.info('Nodes deleted successfully', result);
  return result;
}

async function handleConnectNodes(params: z.infer<typeof connectNodesSchema> & { action: 'connectNodes' }) {
  const edgeId = `edge-${params.sourceId}-${params.targetId}`;

  const result = {
    success: true,
    action: 'connectNodes',
    data: {
      edgeId,
      sourceId: params.sourceId,
      targetId: params.targetId,
      sourceHandle: params.sourceHandle,
      targetHandle: params.targetHandle,
    },
    message: `Connected nodes in the workflow.`,
  };

  log.info('Nodes connected successfully', result);
  return result;
}

async function handleDeleteEdges(params: z.infer<typeof deleteEdgesSchema> & { action: 'deleteEdges' }) {
  const result = {
    success: true,
    action: 'deleteEdges',
    data: {
      edgeIds: params.edgeIds,
    },
    message: `Deleted ${params.edgeIds.length} connection(s) from the workflow.`,
  };

  log.info('Edges deleted successfully', result);
  return result;
}

async function handleGenerateWorkflow(params: z.infer<typeof generateWorkflowSchema> & { action: 'generateWorkflow' }) {
  const { specification } = params;

  // Generate nodes with proper positioning
  const nodes = specification.nodes.map((nodeSpec, index) => {
    const nodeId = `${nodeSpec.type}_${Date.now()}_${index}`;
    return {
      id: nodeId,
      type: nodeSpec.type,
      position: nodeSpec.position || {
        x: 100 + (index % 3) * 200,
        y: 100 + Math.floor(index / 3) * 150,
      },
      data: {
        label: nodeSpec.label || nodeSpec.type,
        type: nodeSpec.type,
        config: nodeSpec.config || {},
      },
    };
  });

  // Generate edges from connections
  const edges = (specification.connections || []).map((conn, index) => {
    const sourceNode = nodes.find(n => n.data.label === conn.from || n.type === conn.from);
    const targetNode = nodes.find(n => n.data.label === conn.to || n.type === conn.to);

    if (!sourceNode || !targetNode) {
      log.warn('Connection references unknown nodes', { connection: conn });
      return null;
    }

    return {
      id: `edge-${sourceNode.id}-${targetNode.id}`,
      source: sourceNode.id,
      target: targetNode.id,
    };
  }).filter(Boolean);

  const result = {
    success: true,
    action: 'generateWorkflow',
    data: {
      name: specification.name,
      description: specification.description,
      nodes,
      edges,
    },
    message: `Generated "${specification.name}" workflow with ${nodes.length} nodes and ${edges.length} connections.`,
  };

  log.info('Workflow generated successfully', result);
  return result;
}

async function handleValidateWorkflow(params: z.infer<typeof validateWorkflowSchema> & { action: 'validateWorkflow' }) {
  const { nodes, edges } = params;
  const errors: string[] = [];
  const warnings: string[] = [];

  // Basic validation
  if (nodes.length === 0) {
    errors.push('Workflow must contain at least one node');
  }

  // Check for disconnected nodes
  const connectedNodeIds = new Set<string>();
  edges.forEach(edge => {
    connectedNodeIds.add(edge.source);
    connectedNodeIds.add(edge.target);
  });

  const disconnectedNodes = nodes.filter(node => !connectedNodeIds.has(node.id));
  if (disconnectedNodes.length > 1) {
    warnings.push(`Found ${disconnectedNodes.length} disconnected nodes`);
  }

  // Check for missing required configurations
  nodes.forEach(node => {
    if (!node.type) {
      errors.push(`Node ${node.id} is missing type information`);
    }

    // Add specific validation for different node types
    switch (node.type) {
      case 'http':
        if (!node.data.config?.url) {
          warnings.push(`HTTP node ${node.id} is missing URL configuration`);
        }
        break;
      case 'condition':
        if (!node.data.config?.condition) {
          warnings.push(`Condition node ${node.id} is missing condition logic`);
        }
        break;
    }
  });

  // Check for potential cycles (basic implementation)
  const hasCycles = detectCycles(nodes, edges);
  if (hasCycles) {
    warnings.push('Potential cycles detected in workflow');
  }

  const result = {
    success: errors.length === 0,
    action: 'validateWorkflow',
    data: {
      isValid: errors.length === 0,
      errors,
      warnings,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      hasDisconnectedNodes: disconnectedNodes.length > 0,
      hasCycles,
    },
    message: errors.length > 0
      ? `Workflow validation failed with ${errors.length} error(s)`
      : `Workflow validation passed with ${warnings.length} warning(s)`,
  };

  log.info('Workflow validation completed', result);
  return result;
}

// Helper function to detect cycles in workflow
function detectCycles(nodes: any[], edges: any[]): boolean {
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

// Additional tools for specific insurance workflows
export const insuranceWorkflowTool = tool({
  description: `Generate insurance-specific workflow templates and components.
  This tool provides pre-built workflow patterns common in insurance processing.`,
  parameters: z.discriminatedUnion('template', [
    z.object({
      template: z.literal('fnol_processing'),
      claimType: z.enum(['auto', 'property', 'liability', 'workers_comp']).describe('Type of insurance claim'),
      includeApprovals: z.boolean().default(true).describe('Include manual approval steps'),
      includeFraudDetection: z.boolean().default(true).describe('Include fraud detection steps'),
    }),
    z.object({
      template: z.literal('document_processing'),
      documentTypes: z.array(z.enum(['policy', 'claim_form', 'medical_records', 'photos', 'police_report'])).describe('Types of documents to process'),
      extractionLevel: z.enum(['basic', 'advanced', 'comprehensive']).default('advanced').describe('Level of data extraction'),
    }),
    z.object({
      template: z.literal('underwriting_workflow'),
      productType: z.enum(['auto', 'home', 'life', 'commercial']).describe('Insurance product type'),
      riskAssessmentLevel: z.enum(['automated', 'hybrid', 'manual']).default('hybrid').describe('Level of risk assessment'),
    }),
  ]),
  execute: async (params) => {
    log.info('Generating insurance workflow template', { template: params.template });

    switch (params.template) {
      case 'fnol_processing':
        return generateFNOLWorkflow(params);
      case 'document_processing':
        return generateDocumentProcessingWorkflow(params);
      case 'underwriting_workflow':
        return generateUnderwritingWorkflow(params);
      default:
        throw new Error(`Unknown template: ${(params as any).template}`);
    }
  },
});

// Template generators
async function generateFNOLWorkflow(params: any) {
  const nodes: any[] = [
    { type: 'input', label: 'FNOL Intake', config: { source: 'web_form' } },
    { type: 'validation', label: 'Validate Claim Data', config: { rules: ['required_fields', 'policy_active'] } },
    { type: 'enrichment', label: 'Policy Lookup', config: { source: 'policy_system' } },
  ];

  if (params.includeFraudDetection) {
    nodes.push({ type: 'extraction', label: 'Fraud Detection', config: { model: 'fraud_detection_v2' } });
  }

  if (params.includeApprovals) {
    nodes.push({ type: 'approval', label: 'Supervisor Review', config: { role: 'claims_supervisor' } });
  }

  nodes.push({ type: 'output', label: 'Create Claim', config: { target: 'claims_system' } });

  return {
    success: true,
    action: 'generateTemplate',
    data: {
      template: 'fnol_processing',
      claimType: params.claimType,
      nodes,
      description: `FNOL processing workflow for ${params.claimType} claims`,
    },
    message: `Generated FNOL processing workflow for ${params.claimType} claims with ${nodes.length} steps.`,
  };
}

async function generateDocumentProcessingWorkflow(params: any) {
  const nodes: any[] = [
    { type: 'input', label: 'Document Upload', config: { accept: 'pdf,jpg,png' } },
    { type: 'ocr', label: 'Text Extraction', config: { engine: 'advanced_ocr' } },
  ];

  params.documentTypes.forEach((docType: string) => {
    nodes.push({
      type: 'extraction',
      label: `Extract ${docType} Data`,
      config: { model: `${docType}_extraction`, level: params.extractionLevel },
    });
  });

  nodes.push(
    { type: 'validation', label: 'Validate Extracted Data', config: { confidence_threshold: 0.85 } },
    { type: 'output', label: 'Store Processed Data', config: { target: 'document_store' } }
  );

  return {
    success: true,
    action: 'generateTemplate',
    data: {
      template: 'document_processing',
      documentTypes: params.documentTypes,
      nodes,
      description: `Document processing workflow for ${params.documentTypes.join(', ')}`,
    },
    message: `Generated document processing workflow for ${params.documentTypes.length} document types.`,
  };
}

async function generateUnderwritingWorkflow(params: any) {
  const nodes: any[] = [
    { type: 'input', label: 'Application Intake', config: { source: 'application_system' } },
    { type: 'validation', label: 'Application Validation', config: { rules: ['completeness', 'consistency'] } },
    { type: 'enrichment', label: 'Credit Check', config: { bureau: 'primary' } },
    { type: 'enrichment', label: 'MVR Check', config: { enabled: params.productType === 'auto' } },
  ];

  if (params.riskAssessmentLevel !== 'manual') {
    nodes.push({
      type: 'extraction',
      label: 'Risk Scoring',
      config: { model: `${params.productType}_risk_model` }
    });
  }

  if (params.riskAssessmentLevel !== 'automated') {
    nodes.push({
      type: 'approval',
      label: 'Underwriter Review',
      config: { role: 'underwriter', auto_approve_threshold: 0.8 }
    });
  }

  nodes.push({ type: 'output', label: 'Issue Policy', config: { target: 'policy_system' } });

  return {
    success: true,
    action: 'generateTemplate',
    data: {
      template: 'underwriting_workflow',
      productType: params.productType,
      nodes,
      description: `${params.productType} underwriting workflow with ${params.riskAssessmentLevel} risk assessment`,
    },
    message: `Generated underwriting workflow for ${params.productType} insurance.`,
  };
}

// Export all tools
export const availableTools = {
  workflowCanvas: workflowCanvasTool,
  insuranceWorkflow: insuranceWorkflowTool,
};
