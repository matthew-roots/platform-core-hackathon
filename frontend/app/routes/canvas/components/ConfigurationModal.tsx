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
import { GlobalSettingsPanel } from "./GlobalSettingsPanel";
import type { NodeData, GlobalSettings } from "../lib/workflow-transformer";
import type { Node, Edge } from "@xyflow/react";
import { getNodeDefinition } from "../lib/nodeRegistry";
import { useCreateTriggerRule } from "../../../queries/triggers";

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
  onUpdateNodeConfig,
}: ConfigurationModalProps) {
  const [outputViewMode, setOutputViewMode] = React.useState<"schema" | "json">(
    "schema",
  );
  const [currentNodeConfig, setCurrentNodeConfig] = React.useState(
    selectedNodeData?.config || {},
  );

  // TanStack Query hook for creating trigger rules
  const createTriggerMutation = useCreateTriggerRule();

  // Update local config when selected node changes
  React.useEffect(() => {
    setCurrentNodeConfig(selectedNodeData?.config || {});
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
      createTriggerMutation.mutate({
        workflowId: triggerConfig.workflowId || "temp-workflow-id", // TODO: Get from context
        eventSource: triggerConfig.eventSource || "HTTP_DIRECT",
        eventType: triggerConfig.eventType || "http",
        enabled:
          triggerConfig.enabled !== undefined ? triggerConfig.enabled : true,
        matchers: triggerConfig.matchers || [],
      }, {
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
        }
      });
    } else {
      // Regular node save
      onSaveNodeConfig(currentNodeConfig);
      onClose();
    }
  };

  if (!isOpen) return null;

  const nodeDefinition = selectedNodeData
    ? getNodeDefinition(selectedNodeData.type)
    : null;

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
              description: field.description || `Extracted ${field.key}`,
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

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onClose}>
      <Modal className="flex justify-center">
        <Dialog className="w-full max-w-8xl">
          <div className="bg-white rounded-xl shadow-xl h-[850px] flex flex-col w-full overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  {selectedNodeData
                    ? nodeDefinition?.title || "Node Configuration"
                    : "Workflow Settings"}
                </h2>
                {selectedNodeData && (
                  <p className="text-sm text-gray-600 mt-1">
                    {selectedNodeData.type}
                  </p>
                )}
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
              {selectedNodeData ? (
                <>
                  {(() => {
                    const nodeDefinition = getNodeDefinition(
                      selectedNodeData.type,
                    );
                    const isTriggerNode =
                      nodeDefinition?.category === "trigger";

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
                        onClick={() => onSaveGlobalSettings(globalSettings)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
