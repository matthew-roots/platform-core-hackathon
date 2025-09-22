import React from 'react';
import { X } from '@untitledui/icons';
import { DialogTrigger, ModalOverlay, Modal, Dialog } from '@/components/application/modals/modal';
import { FormPanel } from './FormPanel';
import { InputsPanel } from './InputsPanel';
import { OutputsPanel } from './OutputsPanel';
import { GlobalSettingsPanel } from './GlobalSettingsPanel';
import type { NodeData, GlobalSettings } from '../lib/workflow-transformer';
import type { Node, Edge } from '@xyflow/react';
import { getNodeDefinition } from '../lib/nodeRegistry';

interface ConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedNodeData: NodeData | null;
  selectedNodeId: string | null;
  globalSettings: GlobalSettings;
  allNodes: Node<NodeData>[];
  allEdges: Edge[];
  onSaveNodeConfig: (config: any) => void;
  onSaveGlobalSettings: (settings: GlobalSettings) => void;
  onUpdateNodeConfig?: (nodeId: string, config: any) => void;
}

export function ConfigurationModal({
  isOpen,
  onClose,
  selectedNodeData,
  selectedNodeId,
  globalSettings,
  allNodes,
  allEdges,
  onSaveNodeConfig,
  onSaveGlobalSettings,
  onUpdateNodeConfig
}: ConfigurationModalProps) {
  const [outputViewMode, setOutputViewMode] = React.useState<'schema' | 'json'>('schema');
  const [currentNodeConfig, setCurrentNodeConfig] = React.useState(selectedNodeData?.config || {});

  // Update local config when selected node changes
  React.useEffect(() => {
    setCurrentNodeConfig(selectedNodeData?.config || {});
  }, [selectedNodeData]);

  if (!isOpen) return null;

  const nodeDefinition = selectedNodeData ? getNodeDefinition(selectedNodeData.type) : null;

  // Handle property configuration changes from FormPanel
  const handlePropertyConfigChange = (propertyConfig: Record<string, any>) => {
    console.log('ConfigurationModal handlePropertyConfigChange:', {
      propertyConfig,
      selectedNodeType: selectedNodeData?.type,
      fieldsToExtract: propertyConfig.fieldsToExtract,
      fields: propertyConfig.fields,
      allKeys: Object.keys(propertyConfig)
    });
    
    const newConfig = {
      ...currentNodeConfig,
      properties: propertyConfig,
      // Auto-generate outputs based on properties for certain node types
      output: generateOutputsFromProperties(selectedNodeData?.type || '', propertyConfig)
    };
    
    console.log('Generated new config:', newConfig);
    
    setCurrentNodeConfig(newConfig);
    
    if (selectedNodeId && selectedNodeData) {
      onUpdateNodeConfig?.(selectedNodeId, newConfig);
    }
  };

  // Generate outputs based on node type and properties
  const generateOutputsFromProperties = (nodeType: string, properties: Record<string, any>) => {
    // Normalize node type by removing version and namespace
    const normalizedType = nodeType.split('@')[0].split('/').pop() || nodeType;
    
    console.log('generateOutputsFromProperties:', {
      nodeType,
      normalizedType,
      properties,
      fieldsToExtract: properties.fieldsToExtract,
      fields: properties.fields,
      allKeys: Object.keys(properties),
      isLLMType: (normalizedType === 'llm_extraction' || normalizedType === 'ai-extraction')
    });
    
    // Check for fields in different possible locations
    const fieldsToExtract = properties.fieldsToExtract || properties.fields;
    
    // Handle LLM extraction and all IGPT nodes the same way - dynamic field extraction
    if ((normalizedType === 'llm_extraction' || normalizedType === 'ai-extraction' || 
         normalizedType === 'fnol_data_extraction' || normalizedType === 'police_reports' || 
         normalizedType === 'medical_records') && fieldsToExtract) {
      console.log('Generating dynamic extraction outputs from:', fieldsToExtract);
      // For all extraction nodes, generate outputs based on user-defined fields to extract
      const outputs: Record<string, any> = {};
      
      if (Array.isArray(fieldsToExtract)) {
        fieldsToExtract.forEach((field: any) => {
          if (field.key) {
            console.log('Adding output for field:', field);
            outputs[field.key] = {
              type: field.field_type || field.type || 'string',
              description: field.description || `Extracted ${field.key}`
            };
          }
        });
      }
      
      // Add standard outputs for all extraction nodes
      outputs.confidence = {
        type: 'number',
        description: 'Confidence score of the extraction'
      };
      
      outputs.metadata = {
        type: 'object',
        description: 'Processing metadata and context'
      };
      
      console.log('Generated dynamic extraction outputs:', outputs);
      return outputs;
    }
    
    if (normalizedType === 'ocr') {
      return {
        text: {
          type: 'string',
          description: 'Extracted text from document'
        },
        confidence: {
          type: 'number',
          description: 'OCR confidence score'
        },
        boundingBoxes: {
          type: 'array',
          description: 'Text bounding box coordinates'
        }
      };
    }
    
    if (normalizedType === 'http' || normalizedType === 'http-request') {
      return {
        response: {
          type: 'object',
          description: 'HTTP response body'
        },
        statusCode: {
          type: 'number',
          description: 'HTTP status code'
        },
        headers: {
          type: 'object',
          description: 'Response headers'
        }
      };
    }
    
    console.log('Using default outputs for type:', normalizedType);
    // Keep existing outputs or use defaults
    return currentNodeConfig.output || {};
  };

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onClose}>
      <Modal className="max-w-7xl h-full max-h-[90vh]">
        <Dialog className="w-full h-full">
          <div className="bg-white rounded-xl shadow-2xl w-full h-full overflow-hidden flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50 flex-shrink-0">
              <div className="flex items-center gap-3">
                {selectedNodeData && nodeDefinition && (
                  <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center">
                    <span className="text-sm">{nodeDefinition.icon}</span>
                  </div>
                )}
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    {selectedNodeData ? nodeDefinition?.title || 'Node Configuration' : 'Workflow Settings'}
                  </h2>
                  {selectedNodeData && (
                    <p className="text-sm text-gray-500">{selectedNodeData.type}</p>
                  )}
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>
            
            {/* Content */}
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
              {selectedNodeData ? (
                <>
                  <div className="flex-1 min-h-0 flex">
                    {/* Left Sidebar - Available Inputs */}
                    <div className="w-80 border-r border-gray-200 bg-gray-50/50 flex flex-col">
                      <div className="p-4 flex-shrink-0 border-b border-gray-200">
                        <h3 className="text-lg font-semibold text-gray-900">INPUTS</h3>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto">
                        <InputsPanel 
                          nodeData={selectedNodeData} 
                          allNodes={allNodes}
                          allEdges={allEdges}
                          currentNodeId={selectedNodeId || undefined}
                        />
                      </div>
                    </div>

                    {/* Center - Node Properties Configuration */}
                    <div className="flex-1 min-h-0 flex flex-col">
                      <div className="p-4 flex-shrink-0 border-b border-gray-200">
                        <h3 className="text-lg font-semibold text-gray-900 mb-3">Node Properties</h3>
                        <div className="flex gap-2">
                          <button className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium">
                            Configuration
                          </button>
                          <div className="ml-auto">
                            <button className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium">
                              Execute Step
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto p-4">
                        <FormPanel
                          nodeData={{...selectedNodeData, config: currentNodeConfig}}
                          onSave={onSaveNodeConfig}
                          onPropertyChange={handlePropertyConfigChange}
                        />
                      </div>
                    </div>

                    {/* Right Sidebar - Node Outputs */}
                    <div className="w-80 border-l border-gray-200 bg-gray-50/50 flex flex-col">
                      <div className="p-4 flex-shrink-0 border-b border-gray-200">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-gray-900">OUTPUTS</h3>
                          <div className="flex gap-2">
                            <button 
                              onClick={() => setOutputViewMode('schema')}
                              className={`px-3 py-1 rounded text-xs font-medium ${
                                outputViewMode === 'schema' 
                                  ? 'bg-purple-600 text-white' 
                                  : 'bg-gray-200 text-gray-700'
                              }`}
                            >
                              Schema
                            </button>
                            <button 
                              onClick={() => setOutputViewMode('json')}
                              className={`px-3 py-1 rounded text-xs font-medium ${
                                outputViewMode === 'json' 
                                  ? 'bg-purple-600 text-white' 
                                  : 'bg-gray-200 text-gray-700'
                              }`}
                            >
                              JSON
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto">
                        <OutputsPanel 
                          nodeData={{...selectedNodeData, config: currentNodeConfig}}
                          viewMode={outputViewMode}
                        />
                      </div>
                    </div>
                  </div>
                  
                  {/* Footer with Save/Cancel buttons */}
                  <div className="flex-shrink-0 border-t border-gray-200 bg-gray-50 px-6 py-4">
                    <div className="flex justify-end gap-3">
                      <button
                        onClick={onClose}
                        className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => onSaveNodeConfig(currentNodeConfig)}
                        className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex-1 min-h-0 overflow-y-auto p-6">
                    <GlobalSettingsPanel
                      settings={globalSettings}
                      onSave={onSaveGlobalSettings}
                    />
                  </div>
                  
                  {/* Footer for Global Settings */}
                  <div className="flex-shrink-0 border-t border-gray-200 bg-gray-50 px-6 py-4">
                    <div className="flex justify-end gap-3">
                      <button
                        onClick={onClose}
                        className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => onSaveGlobalSettings(globalSettings)}
                        className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        Save Settings
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
