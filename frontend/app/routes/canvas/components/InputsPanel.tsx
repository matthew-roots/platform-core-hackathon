import React, { useState, useMemo } from 'react';
import { SearchLg } from '@untitledui/icons';
import type { NodeData } from '../lib/workflow-transformer';
import type { Node, Edge } from '@xyflow/react';

interface InputsPanelProps {
  nodeData: NodeData;
  allNodes: Node<NodeData>[];
  allEdges: Edge[];
  currentNodeId?: string;
}

interface PrecedingNodeOutput {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  outputs: Array<{
    name: string;
    type: string;
    description?: string;
    path: string;
  }>;
}

// Find all nodes that have a direct path to the current node
function findPrecedingNodes(allNodes: Node<NodeData>[], allEdges: Edge[], currentNodeId: string): Node<NodeData>[] {
  const precedingNodeIds = new Set<string>();
  
  // Find direct predecessors (nodes that connect directly to current node)
  const directPredecessors = allEdges
    .filter(edge => edge.target === currentNodeId)
    .map(edge => edge.source);
  
  // Add direct predecessors
  directPredecessors.forEach(nodeId => precedingNodeIds.add(nodeId));
  
  // Recursively find all nodes that lead to the direct predecessors
  const visited = new Set<string>();
  const findTransitivePredecessors = (nodeId: string) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    
    const predecessors = allEdges
      .filter(edge => edge.target === nodeId)
      .map(edge => edge.source);
    
    predecessors.forEach(predId => {
      precedingNodeIds.add(predId);
      findTransitivePredecessors(predId);
    });
  };
  
  directPredecessors.forEach(findTransitivePredecessors);
  
  // Return the actual node objects
  return allNodes.filter(node => precedingNodeIds.has(node.id));
}

// Get default outputs for different step types
function getDefaultOutputsForStepType(stepType: string): Record<string, string> {
  // Normalize step type by removing version and namespace
  const normalizedType = stepType.split('@')[0].split('/').pop() || stepType;
  
  const defaultOutputs: Record<string, Record<string, string>> = {
    'llm_extraction': {
      'extractedData': 'AI extracted data from document',
      'confidence': 'Confidence score of extraction',
      'metadata': 'Processing metadata'
    },
    'ai-extraction': {
      'extractedData': 'AI extracted data from document',
      'confidence': 'Confidence score of extraction',
      'metadata': 'Processing metadata'
    },
    'ocr': {
      'text': 'Extracted text from document',
      'confidence': 'OCR confidence score',
      'boundingBoxes': 'Text bounding box coordinates'
    },
    'http': {
      'response': 'HTTP response body',
      'statusCode': 'HTTP status code',
      'headers': 'Response headers'
    },
    'http-request': {
      'response': 'HTTP response body',
      'statusCode': 'HTTP status code',
      'headers': 'Response headers'
    },
    'conditional-switch': {
      'result': 'Condition evaluation result',
      'matchedCondition': 'Which condition was matched'
    }
  };
  
  return defaultOutputs[normalizedType] || defaultOutputs[stepType] || {};
}

export function InputsPanel({ nodeData, allNodes, allEdges, currentNodeId }: InputsPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');

  // Calculate preceding node outputs
  const precedingOutputs = useMemo((): PrecedingNodeOutput[] => {
    const outputs: PrecedingNodeOutput[] = [];

    if (!currentNodeId || !allNodes.length) {
      return outputs;
    }

    // Find all nodes that come before the current node
    const precedingNodes = findPrecedingNodes(allNodes, allEdges, currentNodeId);

    // Extract outputs from each preceding node
    precedingNodes.forEach((node: Node<NodeData>) => {
      const nodeConfig = node.data?.config || {};
      
      // Check if this node has configured outputs
      if (!nodeConfig.output || Object.keys(nodeConfig.output).length === 0) {
        // If no explicit outputs configured, use default outputs based on step type
        const defaultOutputs = getDefaultOutputsForStepType(node.data?.type || '');
        
        if (Object.keys(defaultOutputs).length > 0) {
          const nodeOutputs = Object.entries(defaultOutputs).map(
            ([outputName, description]) => ({
              name: outputName,
              type: 'string', // Default type
              description,
              path: `{{${node.id}.${outputName}}}`,
            })
          );

          if (nodeOutputs.length > 0) {
            outputs.push({
              nodeId: node.id,
              nodeName: node.data?.label || node.data?.type || node.id,
              nodeType: node.data?.type || 'unknown',
              outputs: nodeOutputs,
            });
          }
        }
        return;
      }

      // Handle explicitly configured outputs
      const nodeOutputs = Object.entries(nodeConfig.output).map(
        ([outputName, outputConfig]: [string, any]) => ({
          name: outputName,
          type: outputConfig.type || 'string',
          description: outputConfig.description || `Output: ${outputName}`,
          path: `{{${node.id}.${outputName}}}`,
        })
      );

      if (nodeOutputs.length > 0) {
        outputs.push({
          nodeId: node.id,
          nodeName: node.data?.label || node.data?.type || node.id,
          nodeType: node.data?.type || 'unknown',
          outputs: nodeOutputs,
        });
      }
    });

    return outputs;
  }, [allNodes, allEdges, currentNodeId]);

  // Handle drag start for variables
  const handleDragStart = (
    e: React.DragEvent,
    variablePath: string,
    displayName: string,
    variableType: string
  ) => {
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({
        type: 'variable',
        variablePath,
        displayName,
        variableType,
      })
    );
    e.dataTransfer.effectAllowed = 'copy';
    e.currentTarget.classList.add('opacity-50', 'scale-95');
  };

  const handleDragEnd = (e: React.DragEvent) => {
    e.currentTarget.classList.remove('opacity-50', 'scale-95');
  };

  // Filter items based on search term
  const filteredPrecedingOutputs = useMemo(() => {
    if (!searchTerm) return precedingOutputs;

    return precedingOutputs
      .map(node => ({
        ...node,
        outputs: node.outputs.filter(output =>
          output.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          node.nodeName.toLowerCase().includes(searchTerm.toLowerCase())
        ),
      }))
      .filter(node => node.outputs.length > 0);
  }, [precedingOutputs, searchTerm]);

  // Get node type color
  const getNodeTypeColor = (nodeType: string) => {
    const colors: Record<string, string> = {
      'ai-extraction': 'bg-purple-400',
      'ocr': 'bg-blue-400',
      'http-request': 'bg-green-400',
      'conditional-switch': 'bg-orange-400',
      'webhook': 'bg-blue-400',
      'default': 'bg-gray-400'
    };
    return colors[nodeType] || colors.default;
  };

  return (
    <div className="flex flex-col h-full">
      {/* Search */}
      <div className="p-4 border-b border-gray-200">
        <div className="relative">
          <SearchLg className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search variables and outputs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          />
        </div>
      </div>

      {/* Available Inputs */}
      <div className="flex-1 overflow-y-auto">
        <div className="space-y-4 p-4">
          {/* Preceding Node Outputs */}
          {filteredPrecedingOutputs.map((node) => (
            <div key={node.nodeId}>
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-4 h-4 rounded ${getNodeTypeColor(node.nodeType)}`}></div>
                <span className="text-sm font-medium text-gray-700">{node.nodeName}</span>
                <span className="text-xs text-gray-500">
                  {node.outputs.length} item{node.outputs.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div className="ml-6 space-y-1">
                {node.outputs.map((output, index) => (
                  <div
                    key={index}
                    className="group flex items-center justify-between py-2 px-3 cursor-grab hover:bg-blue-50 rounded-lg border border-transparent hover:border-blue-200 transition-all duration-200 select-none"
                    draggable
                    onDragStart={(e) => handleDragStart(e, output.path, `${node.nodeName}.${output.name}`, output.type)}
                    onDragEnd={handleDragEnd}
                    title={output.description || `Output from ${node.nodeName}`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-blue-400 rounded-full opacity-60 group-hover:opacity-100"></div>
                      <span className="text-sm text-gray-700 font-medium">{output.name}</span>
                    </div>
                    <span className="text-xs text-gray-500 font-mono bg-gray-100 px-2 py-1 rounded">
                      {output.type}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* No results message */}
          {searchTerm && filteredPrecedingOutputs.length === 0 && (
            <div className="text-center py-8">
              <p className="text-sm text-gray-500">No variables found matching "{searchTerm}"</p>
              <p className="text-xs text-gray-400 mt-1">Try a different search term</p>
            </div>
          )}

          {/* Empty state when no preceding nodes */}
          {!searchTerm && precedingOutputs.length === 0 && (
            <div className="text-center py-8">
              <p className="text-sm text-gray-500">No preceding nodes found</p>
              <p className="text-xs text-gray-400 mt-1">
                Add nodes before this one to see their outputs here
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
