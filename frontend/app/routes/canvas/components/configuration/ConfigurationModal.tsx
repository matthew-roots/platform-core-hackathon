import React from "react";
import { X } from "@untitledui/icons";
import {
  ModalOverlay,
  Modal,
  Dialog,
} from "@/components/application/modals/modal";
import { FormPanel } from "./FormPanel";
import { InputsPanel } from "./InputsPanel";
import { OutputsPanel } from "./OutputsPanel";
import { IGPTConfigurationTable } from "./IGPTConfigurationTable";
import { FileUploader } from "../FileUploader";
import type { NodeData } from "../../lib/workflow-transformer";
import type { Node, Edge } from "@xyflow/react";
import { getNodeDefinition } from "../../lib/nodeRegistry";
import { useCreateTriggerRule } from "../../../../queries/triggers";

interface ConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedNodeData: NodeData | null;
  selectedNodeId: string | null;
  allNodes: Node<NodeData>[];
  allEdges: Edge[];
  onSaveNodeConfig: (config: any) => void;
  onUpdateNodeConfig?: (nodeId: string, config: any) => void;
}

// Helper function to merge schema defaults with current config
const mergeSchemaDefaults = (schema: any, currentConfig: any): any => {
  if (!schema || !schema.input || !schema.input.properties) {
    return currentConfig;
  }

  const merged = { ...currentConfig };
  
  // Ensure input object exists
  if (!merged.input) {
    merged.input = {};
  }

  // Apply defaults from schema
  Object.keys(schema.input.properties).forEach(key => {
    const property = schema.input.properties[key];
    if (property.default !== undefined && merged.input[key] === undefined) {
      merged.input[key] = property.default;
    }
  });

  return merged;
};

export function ConfigurationModal({
  isOpen,
  onClose,
  selectedNodeData,
  selectedNodeId,
  allNodes,
  allEdges,
  onSaveNodeConfig,
  onUpdateNodeConfig,
}: ConfigurationModalProps) {
  const [outputViewMode, setOutputViewMode] = React.useState<"schema" | "json">(
    "schema",
  );
  
  // Initialize config with schema defaults merged in
  const getInitialConfig = () => {
    if (!selectedNodeData) return {};
    
    const nodeDefinition = getNodeDefinition(selectedNodeData.type);
    const baseConfig = selectedNodeData?.config || {};
    
    // Merge schema defaults if available
    if (nodeDefinition?.schema) {
      return mergeSchemaDefaults(nodeDefinition.schema, baseConfig);
    }
    
    return baseConfig;
  };

  const [currentNodeConfig, setCurrentNodeConfig] = React.useState(getInitialConfig());

  // TanStack Query hook for creating trigger rules
  const createTriggerMutation = useCreateTriggerRule();

  // Update local config when selected node changes
  React.useEffect(() => {
    const newConfig = getInitialConfig();
    setCurrentNodeConfig(newConfig);
  }, [selectedNodeData]);

  // Handle saving trigger nodes by calling the API
  const handleSave = async () => {
    if (!selectedNodeData || !selectedNodeId) return;

    const nodeDefinition = getNodeDefinition(selectedNodeData.type);
    const isTriggerNode = nodeDefinition?.category === "trigger";

    if (isTriggerNode) {
      // Extract trigger configuration from the node config
      const triggerConfig = currentNodeConfig.input || {};

      // Use TanStack Query mutation
      createTriggerMutation.mutate(
        {
          workflowId: triggerConfig.workflowId || "temp-workflow-id", // TODO: Get from context
          eventSource: triggerConfig.eventSource || "HTTP_DIRECT",
          eventType: triggerConfig.eventType || "http",
          enabled:
            triggerConfig.enabled !== undefined ? triggerConfig.enabled : true,
          matchers: triggerConfig.matchers || [],
        },
        {
          onSuccess: () => {
            console.log("Trigger rule created successfully");
            // Save to local config for UI state and close modal
            onSaveNodeConfig(currentNodeConfig);
            onClose();
          },
          onError: (error) => {
            console.error("Failed to create trigger rule:", error);
            // Could show a toast notification here
            alert("Failed to create trigger rule. Please try again.");
          },
        },
      );
    } else {
      // Regular node save
      onSaveNodeConfig(currentNodeConfig);
      onClose();
    }
  };

  if (!isOpen || !selectedNodeData) return null;

  const nodeDefinition = getNodeDefinition(selectedNodeData.type);

  // Handle property configuration changes from FormPanel
  const handlePropertyConfigChange = (propertyConfig: Record<string, any>) => {
    console.log("ConfigurationModal handlePropertyConfigChange:", {
      propertyConfig,
      selectedNodeType: selectedNodeData?.type,
      fieldsToExtract: propertyConfig.fieldsToExtract,
      fields: propertyConfig.fields,
      allKeys: Object.keys(propertyConfig),
    });

    const newConfig = {
      ...currentNodeConfig,
      properties: propertyConfig,
      // Auto-generate outputs based on properties for certain node types
      output: generateOutputsFromProperties(
        selectedNodeData?.type || "",
        propertyConfig,
      ),
    };

    console.log("Generated new config:", newConfig);

    setCurrentNodeConfig(newConfig);

    if (selectedNodeId && selectedNodeData) {
      onUpdateNodeConfig?.(selectedNodeId, newConfig);
    }
  };

  // Generate outputs based on node type and properties
  const generateOutputsFromProperties = (
    nodeType: string,
    properties: Record<string, any>,
  ) => {
    // Normalize node type by removing version and namespace
    const normalizedType = nodeType.split("@")[0].split("/").pop() || nodeType;

    console.log("generateOutputsFromProperties:", {
      nodeType,
      normalizedType,
      properties,
      fieldsToExtract: properties.fieldsToExtract,
      fields: properties.fields,
      allKeys: Object.keys(properties),
      isLLMType:
        normalizedType === "llm_extraction" ||
        normalizedType === "ai-extraction",
    });

    // Check for fields in different possible locations
    const fieldsToExtract = properties.fieldsToExtract || properties.fields;

    // Handle LLM extraction and all IGPT nodes the same way - dynamic field extraction
    if (
      (normalizedType === "llm_extraction" ||
        normalizedType === "ai-extraction" ||
        normalizedType === "fnol_data_extraction" ||
        normalizedType === "police_reports" ||
        normalizedType === "medical_records") &&
      fieldsToExtract
    ) {
      console.log(
        "Generating dynamic extraction outputs from:",
        fieldsToExtract,
      );
      // For all extraction nodes, generate outputs based on user-defined fields to extract
      const outputs: Record<string, any> = {};

      if (Array.isArray(fieldsToExtract)) {
        fieldsToExtract.forEach((field: any) => {
          if (field.key) {
            console.log("Adding output for field:", field);
            outputs[field.key] = {
              type: field.field_type || field.type || "string",
              description: field.description || field.key,
            };
          }
        });
      }

      // Add standard outputs for all extraction nodes
      outputs.confidence = {
        type: "number",
        description: "Confidence score of the extraction",
      };

      outputs.metadata = {
        type: "object",
        description: "Processing metadata and context",
      };

      console.log("Generated dynamic extraction outputs:", outputs);
      return outputs;
    }

    if (normalizedType === "ocr") {
      return {
        text: {
          type: "string",
          description: "Extracted text from document",
        },
        confidence: {
          type: "number",
          description: "OCR confidence score",
        },
        boundingBoxes: {
          type: "array",
          description: "Text bounding box coordinates",
        },
      };
    }

    if (normalizedType === "http" || normalizedType === "http-request") {
      return {
        response: {
          type: "object",
          description: "HTTP response body",
        },
        statusCode: {
          type: "number",
          description: "HTTP status code",
        },
        headers: {
          type: "object",
          description: "Response headers",
        },
      };
    }

    if (normalizedType === "if" || normalizedType === "conditional_switch") {
      // Control flow nodes don't generate data outputs, they control flow
      return {};
    }

    console.log("Using default outputs for type:", normalizedType);
    // Keep existing outputs or use defaults
    return currentNodeConfig.output || {};
  };

  // Check if this is the Manual File Upload node that needs specialized modal
  const isManualFileUpload = selectedNodeData?.type === "Manual File Upload";

  // Handler for when files are uploaded in the FileUploader
  const handleFilesUploaded = (uploadedFiles: any[]) => {
    if (!selectedNodeId) return;

    // Transform uploaded files to match the schema format
    const files = uploadedFiles.map(file => ({
      id: file.id,
      name: file.name,
      size: file.size,
      type: file.type,
      storageId: file.uploadResult?.storageId || file.uploadResult?.id
    }));

    // Create the output configuration according to the schema
    const outputConfig = {
      files: files,
      totalFiles: files.length
    };

    // Save to node configuration
    const updatedConfig = {
      ...selectedNodeData?.config,
      output: outputConfig
    };

    onSaveNodeConfig(updatedConfig);
    console.log("Saved uploaded files to node config:", outputConfig);
  };

  // Check if this is the IGPT node type that needs specialized modal
  const isIGPTDocumentExtraction =
    selectedNodeData?.type === "iGPT: Document Classification and Extraction";

  // If it's the Manual File Upload node, render the FileUploader instead of the modal
  if (isManualFileUpload) {
    return (
      <ModalOverlay isOpen={isOpen} onOpenChange={onClose}>
        <Modal className="flex justify-center">
          <Dialog className="w-full max-w-2xl">
            <div className="bg-white rounded-xl shadow-xl flex flex-col w-full overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    📁 Manual File Upload
                  </h2>
                  <p className="text-sm text-gray-600 mt-1">
                    Upload files to trigger workflow execution
                  </p>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 bg-white hover:bg-gray-50 border border-gray-300 rounded transition-colors"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* FileUploader Content */}
              <div className="p-6 flex-1">
                <FileUploader 
                  isDisabled={false} 
                  onFilesUploaded={handleFilesUploaded}
                />
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end p-6 border-t border-gray-200 flex-shrink-0">
                <button
                  onClick={onClose}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  Done
                </button>
              </div>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    );
  }

  // If it's the IGPT node, render the specialized modal instead
  if (isIGPTDocumentExtraction) {
    const igptConfig = {
      documentType: currentNodeConfig.input?.documentType,
      fields: currentNodeConfig.input?.fields || [],
    };

    return (
      <IGPTConfigurationTable
        isOpen={isOpen}
        nodeConfig={igptConfig}
        onSave={(config: any) => {
          const updatedConfig = {
            ...currentNodeConfig,
            input: {
              documentType: config.documentType,
              fields: config.fields,
            },
          };
          setCurrentNodeConfig(updatedConfig);
          onSaveNodeConfig(updatedConfig);
        }}
        onBack={onClose}
      />
    );
  }

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onClose}>
      <Modal className="flex justify-center">
        <Dialog className="w-full max-w-8xl">
          <div className="bg-white rounded-xl shadow-xl h-[850px] flex flex-col w-full overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  {nodeDefinition?.title || "Node Configuration"}
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  {selectedNodeData?.type}
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-2 bg-white hover:bg-gray-50 border border-gray-300 rounded transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
              {(() => {
                const nodeDefinition = getNodeDefinition(
                  selectedNodeData?.type || "",
                );
                const isTriggerNode = nodeDefinition?.category === "trigger";

                return isTriggerNode ? (
                  /* Two Panel Layout for Trigger Nodes */
                  <div className="grid grid-cols-2 flex-1 min-h-0">
                    {/* Inputs Panel */}
                    <div className="border-r border-gray-200 overflow-auto">
                      <InputsPanel
                        nodeData={selectedNodeData}
                        allNodes={allNodes}
                        allEdges={allEdges}
                        currentNodeId={selectedNodeId || undefined}
                      />
                    </div>

                    {/* Center - Node Properties Configuration */}
                    <div className="overflow-auto p-4">
                      <FormPanel
                        nodeData={{
                          ...selectedNodeData,
                          config: currentNodeConfig,
                        }}
                        onSave={onSaveNodeConfig}
                        onPropertyChange={handlePropertyConfigChange}
                      />
                    </div>
                  </div>
                ) : (
                  /* Three Panel Layout for Regular Nodes */
                  <div className="grid grid-cols-3 flex-1 min-h-0">
                    {/* Inputs Panel */}
                    <div className="border-r border-gray-200 overflow-auto">
                      <InputsPanel
                        nodeData={selectedNodeData}
                        allNodes={allNodes}
                        allEdges={allEdges}
                        currentNodeId={selectedNodeId || undefined}
                      />
                    </div>

                    {/* Center - Node Properties Configuration */}
                    <div className="border-r border-gray-200 overflow-auto p-4">
                      <FormPanel
                        nodeData={{
                          ...selectedNodeData,
                          config: currentNodeConfig,
                        }}
                        onSave={onSaveNodeConfig}
                        onPropertyChange={handlePropertyConfigChange}
                      />
                    </div>

                    {/* Right Sidebar - Node Outputs */}
                    <div className="overflow-auto">
                      <OutputsPanel
                        nodeData={{
                          ...selectedNodeData,
                          config: currentNodeConfig,
                        }}
                        viewMode={outputViewMode}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Footer with Save/Cancel buttons */}
              <div className="flex items-center justify-between p-6 border-t border-gray-200 flex-shrink-0">
                <div>{/* Could add unsaved changes indicator here */}</div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={onClose}
                    className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={createTriggerMutation.isPending}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {createTriggerMutation.isPending ? "Creating..." : "Save"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
