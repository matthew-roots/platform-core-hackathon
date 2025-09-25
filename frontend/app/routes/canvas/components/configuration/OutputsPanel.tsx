import { useState } from "react";
import type { NodeData } from "../../lib/workflow-transformer";
import { getNodeDefinition } from "../../lib/nodeRegistry";

interface OutputsPanelProps {
  nodeData: NodeData;
  viewMode?: "schema" | "json";
}

type OutputTab = "configure" | "schema" | "preview";

export function OutputsPanel({ nodeData }: OutputsPanelProps) {
  const [activeTab, setActiveTab] = useState<OutputTab>("configure");
  const nodeDefinition = getNodeDefinition(nodeData.type);
  const currentOutputs = nodeData.config?.output || {};
  const properties = nodeData.config?.properties || {};
  const inputConfig = nodeData.config?.input || {};

  // Debug logging
  console.log("OutputsPanel Debug:", {
    nodeType: nodeData.type,
    properties,
    inputConfig,
    fieldsToExtract: properties.fieldsToExtract || inputConfig.fieldsToExtract,
    fields: properties.fields || inputConfig.fields,
    allPropertiesKeys: Object.keys(properties),
    allInputKeys: Object.keys(inputConfig),
    currentOutputs,
    nodeConfig: nodeData.config,
  });

  if (!nodeDefinition) {
    return <div className="p-4 text-red-600">Unknown node type</div>;
  }

  // Generate expected outputs based on node type and configuration
  const getExpectedOutputs = () => {
    // Normalize node type by removing version and namespace
    const normalizedType =
      nodeData.type.split("@")[0].split("/").pop() || nodeData.type;

    // Check for fieldsToExtract in both properties and input config, and also check for 'fields'
    const fieldsToExtract =
      properties.fieldsToExtract ||
      inputConfig.fieldsToExtract ||
      properties.fields ||
      inputConfig.fields;

    console.log("OutputsPanel getExpectedOutputs:", {
      originalType: nodeData.type,
      normalizedType,
      hasFieldsToExtract: !!fieldsToExtract,
      fieldsToExtract,
      fieldsSource: properties.fieldsToExtract
        ? "properties.fieldsToExtract"
        : inputConfig.fieldsToExtract
          ? "inputConfig.fieldsToExtract"
          : properties.fields
            ? "properties.fields"
            : inputConfig.fields
              ? "inputConfig.fields"
              : "none",
      isMatchingType:
        normalizedType === "llm_extraction" ||
        normalizedType === "ai-extraction",
    });

    if (
      (normalizedType === "llm_extraction" ||
        normalizedType === "ai-extraction") &&
      fieldsToExtract
    ) {
      console.log("Generating LLM extraction outputs...");
      // For LLM extraction, outputs are based on fields to extract
      const outputs: Record<string, any> = {};

      if (Array.isArray(fieldsToExtract)) {
        fieldsToExtract.forEach((field: any) => {
          if (field.key) {
            console.log("Adding field output:", field);
            outputs[field.key] = {
              type: field.type || "string",
              description: field.description || `Extracted ${field.key}`,
              source: "Generated from fieldsToExtract configuration",
            };
          }
        });
      }

      // Add common outputs
      outputs.confidence = {
        type: "number",
        description: "Confidence score of the extraction",
        source: "System generated",
      };

      outputs.metadata = {
        type: "object",
        description: "Processing metadata and context",
        source: "System generated",
      };

      console.log("Generated outputs:", outputs);
      return outputs;
    }

    console.log("Using schema/configured outputs fallback");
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
        case "string":
          jsonExample[key] = "example_string_value";
          break;
        case "number":
          jsonExample[key] = 42;
          break;
        case "boolean":
          jsonExample[key] = true;
          break;
        case "array":
          jsonExample[key] = ["item1", "item2"];
          break;
        case "object":
          jsonExample[key] = { property: "value" };
          break;
        default:
          jsonExample[key] = null;
      }
    });

    return JSON.stringify(jsonExample, null, 2);
  };

  // Check if this is an IGPT step
  const normalizedType =
    nodeData.type.split("@")[0].split("/").pop() || nodeData.type;
  const isIgptStep =
    normalizedType === "fnol_data_extraction" ||
    normalizedType === "police_reports" ||
    normalizedType === "medical_records" ||
    normalizedType === "llm_extraction" ||
    normalizedType === "ai-extraction";

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          OUTPUTS
        </h3>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <nav className="flex space-x-8 px-4" aria-label="Tabs">
          <button
            type="button"
            onClick={() => setActiveTab("configure")}
            className={`py-3 px-1 border-b-2 font-medium text-sm ${
              activeTab === "configure"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Configure
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("schema")}
            className={`py-3 px-1 border-b-2 font-medium text-sm ${
              activeTab === "schema"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Schema
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("preview")}
            className={`py-3 px-1 border-b-2 font-medium text-sm ${
              activeTab === "preview"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Preview
          </button>
        </nav>
      </div>

      {/* Output Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "configure" && (
          <div className="space-y-3">
            {isIgptStep ? (
              // For IGPT steps, show simplified output configuration
              Object.keys(expectedOutputs).length > 0 ? (
                Object.entries(expectedOutputs).map(
                  ([key, output]: [string, any]) => (
                    <div key={key} className="bg-gray-50 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Output Name
                          </label>
                          <input
                            type="text"
                            value={key}
                            disabled
                            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-gray-100"
                            placeholder="Enter output name..."
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            This will be available as an output from this step
                          </p>
                        </div>
                      </div>
                    </div>
                  ),
                )
              ) : (
                <div className="text-center py-8 text-gray-500">
                  No extraction fields configured yet. Add extraction fields in
                  the step settings to see auto-generated outputs here.
                </div>
              )
            ) : // Non-IGPT steps show the full output configuration interface
            Object.keys(expectedOutputs).length > 0 ? (
              Object.entries(expectedOutputs).map(
                ([key, output]: [string, any]) => (
                  <div
                    key={key}
                    className="bg-gray-50 rounded-lg p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 space-y-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Output Name
                          </label>
                          <input
                            type="text"
                            value={key}
                            disabled
                            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-gray-100"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Description
                          </label>
                          <textarea
                            value={output.description || ""}
                            disabled
                            rows={2}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-gray-100"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Type
                          </label>
                          <select
                            value={output.type || "string"}
                            disabled
                            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-gray-100"
                          >
                            <option value="string">String</option>
                            <option value="number">Number</option>
                            <option value="boolean">Boolean</option>
                            <option value="object">Object</option>
                            <option value="array">Array</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                ),
              )
            ) : (
              <div className="text-center py-8 text-gray-500">
                No outputs configured for this step.
              </div>
            )}
          </div>
        )}

        {activeTab === "schema" && (
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="font-mono text-sm text-gray-800">
              <div className="mb-2 text-gray-600 font-medium">
                Response Schema:
              </div>
              <div className="space-y-2">
                {Object.entries(expectedOutputs).map(
                  ([key, output]: [string, any]) => (
                    <div key={key} className="flex items-center space-x-2">
                      <span className="text-blue-600 font-medium">{key}</span>
                      <span className="text-gray-500">
                        {output.type || "string"}
                      </span>
                      <span className="text-xs text-gray-400 bg-gray-200 px-2 py-1 rounded">
                        optional
                      </span>
                    </div>
                  ),
                )}
                {Object.keys(expectedOutputs).length === 0 && (
                  <div className="text-gray-500 italic">No schema defined</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "preview" && (
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="font-mono text-sm text-gray-800">
              <div className="mb-2">Sample Response: {`{`}</div>
              <div className="ml-4 space-y-1">
                {Object.entries(expectedOutputs).map(
                  ([key, output]: [string, any], index) => (
                    <div key={key}>
                      <span className="text-blue-600">"{key}"</span>:{" "}
                      <span className="text-green-600">
                        {output.type === "string" && '"sample_value"'}
                        {output.type === "number" && "42"}
                        {output.type === "boolean" && "true"}
                        {output.type === "object" && "{}"}
                        {output.type === "array" && "[]"}
                        {(!output.type || output.type === "string") &&
                          '"sample_value"'}
                      </span>
                      {index < Object.keys(expectedOutputs).length - 1 && ","}
                    </div>
                  ),
                )}
              </div>
              <div>{`}`}</div>
              {Object.keys(expectedOutputs).length === 0 && (
                <div className="text-gray-500 italic ml-4">
                  No preview available
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
