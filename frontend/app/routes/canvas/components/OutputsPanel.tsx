import type { NodeData } from '../lib/workflow-transformer';
import { getNodeDefinition } from '../lib/nodeRegistry';

interface OutputsPanelProps {
  nodeData: NodeData;
  viewMode?: 'schema' | 'json';
}

export function OutputsPanel({ nodeData, viewMode = 'schema' }: OutputsPanelProps) {
  const nodeDefinition = getNodeDefinition(nodeData.type);
  const currentOutputs = nodeData.config?.output || {};
  const properties = nodeData.config?.properties || {};
  const inputConfig = nodeData.config?.input || {};

  // Debug logging
  console.log('OutputsPanel Debug:', {
    nodeType: nodeData.type,
    properties,
    inputConfig,
    fieldsToExtract: properties.fieldsToExtract || inputConfig.fieldsToExtract,
    fields: properties.fields || inputConfig.fields,
    allPropertiesKeys: Object.keys(properties),
    allInputKeys: Object.keys(inputConfig),
    currentOutputs,
    nodeConfig: nodeData.config
  });

  if (!nodeDefinition) {
    return <div className="p-4 text-red-600">Unknown node type</div>;
  }

  // Generate expected outputs based on node type and configuration
  const getExpectedOutputs = () => {
    // Normalize node type by removing version and namespace
    const normalizedType = nodeData.type.split('@')[0].split('/').pop() || nodeData.type;
    
    // Check for fieldsToExtract in both properties and input config, and also check for 'fields'
    const fieldsToExtract = properties.fieldsToExtract || inputConfig.fieldsToExtract || properties.fields || inputConfig.fields;
    
    console.log('OutputsPanel getExpectedOutputs:', {
      originalType: nodeData.type,
      normalizedType,
      hasFieldsToExtract: !!fieldsToExtract,
      fieldsToExtract,
      fieldsSource: properties.fieldsToExtract ? 'properties.fieldsToExtract' : 
                   inputConfig.fieldsToExtract ? 'inputConfig.fieldsToExtract' :
                   properties.fields ? 'properties.fields' :
                   inputConfig.fields ? 'inputConfig.fields' : 'none',
      isMatchingType: (normalizedType === 'llm_extraction' || normalizedType === 'ai-extraction')
    });
    
    if ((normalizedType === 'llm_extraction' || normalizedType === 'ai-extraction') && fieldsToExtract) {
      console.log('Generating LLM extraction outputs...');
      // For LLM extraction, outputs are based on fields to extract
      const outputs: Record<string, any> = {};
      
      if (Array.isArray(fieldsToExtract)) {
        fieldsToExtract.forEach((field: any) => {
          if (field.key) {
            console.log('Adding field output:', field);
            outputs[field.key] = {
              type: field.type || 'string',
              description: field.description || `Extracted ${field.key}`,
              source: 'Generated from fieldsToExtract configuration'
            };
          }
        });
      }
      
      // Add common outputs
      outputs.confidence = {
        type: 'number',
        description: 'Confidence score of the extraction',
        source: 'System generated'
      };
      
      outputs.metadata = {
        type: 'object',
        description: 'Processing metadata and context',
        source: 'System generated'
      };
      
      console.log('Generated outputs:', outputs);
      return outputs;
    }
    
    console.log('Using schema/configured outputs fallback');
    // Use default outputs from schema or configured outputs
    const schemaOutputs = nodeDefinition.schema.output?.properties || {};
    const configuredOutputs = currentOutputs;
    
    return { ...schemaOutputs, ...configuredOutputs };
  };

  const expectedOutputs = getExpectedOutputs();

  // Generate JSON preview of the outputs
  const generateJsonPreview = () => {
    const jsonExample: Record<string, any> = {};
    
    Object.entries(expectedOutputs).forEach(([key, output]: [string, any]) => {
      switch (output.type) {
        case 'string':
          jsonExample[key] = 'example_string_value';
          break;
        case 'number':
          jsonExample[key] = 42;
          break;
        case 'boolean':
          jsonExample[key] = true;
          break;
        case 'array':
          jsonExample[key] = ['item1', 'item2'];
          break;
        case 'object':
          jsonExample[key] = { property: 'value' };
          break;
        default:
          jsonExample[key] = null;
      }
    });
    
    return JSON.stringify(jsonExample, null, 2);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Current View */}
      {viewMode === 'schema' ? (
        <>
          {/* Expected Outputs based on Configuration */}
          <div className="p-4 border-b border-gray-200 bg-green-50">
            <h3 className="text-sm font-medium text-gray-900 mb-3">EXPECTED OUTPUTS</h3>
            {Object.keys(expectedOutputs).length > 0 ? (
              <div className="space-y-2">
                {Object.entries(expectedOutputs).map(([key, output]: [string, any]) => (
                  <div key={key} className="bg-white p-3 rounded border">
                    <div className="flex items-center justify-between mb-1">
                      <div className="text-sm font-medium text-gray-700">{key}</div>
                      <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">
                        {output.type || 'any'}
                      </span>
                    </div>
                    {output.description && (
                      <p className="text-xs text-gray-600 mb-1">{output.description}</p>
                    )}
                    <div className="text-xs font-mono text-gray-500 mt-1">
                      Access: <code className="bg-gray-100 px-1 py-0.5 rounded">
                        {`{{${nodeData.label || 'node'}.${key}}}`}
                      </code>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-gray-500 italic text-center py-4">
                No outputs expected. Configure node properties to see outputs.
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* JSON Preview */}
          <div className="p-4 border-b border-gray-200 bg-blue-50">
            <h3 className="text-sm font-medium text-gray-900 mb-3">JSON PREVIEW</h3>
            {Object.keys(expectedOutputs).length > 0 ? (
              <pre className="bg-white p-3 rounded border text-xs font-mono text-gray-700 overflow-auto max-h-96">
                {generateJsonPreview()}
              </pre>
            ) : (
              <div className="text-sm text-gray-500 italic text-center py-4">
                No outputs configured. Configure node properties to see JSON preview.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
