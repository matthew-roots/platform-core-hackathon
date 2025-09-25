import React, { useState, useEffect } from "react";
import type { NodeData } from "../../lib/workflow-transformer";
import { getNodeDefinition } from "../../lib/nodeRegistry";

interface FormPanelProps {
  nodeData: NodeData;
  onSave: (config: any) => void;
  onPropertyChange?: (properties: Record<string, any>) => void;
}

export function FormPanel({
  nodeData,
  onSave,
  onPropertyChange,
}: FormPanelProps) {
  const [config, setConfig] = useState(nodeData.config || {});
  const nodeDefinition = getNodeDefinition(nodeData.type);

  useEffect(() => {
    setConfig(nodeData.config || {});
  }, [nodeData]);

  if (!nodeDefinition) {
    return (
      <div className="p-4 text-red-600">Unknown node type: {nodeData.type}</div>
    );
  }

  const handleSave = () => {
    onSave(config);
  };

  const handleInputChange = (path: string, value: any) => {
    setConfig((prev: any) => {
      const newConfig = { ...prev };
      const keys = path.split(".");
      let current = newConfig;

      for (let i = 0; i < keys.length - 1; i++) {
        if (!current[keys[i]]) {
          current[keys[i]] = {};
        }
        current = current[keys[i]];
      }

      current[keys[keys.length - 1]] = value;

      // Notify parent of property changes
      if (onPropertyChange) {
        // Send both input and properties data to parent
        const allProperties = {
          ...newConfig.properties,
          ...newConfig.input,
        };
        console.log("FormPanel onPropertyChange:", {
          path,
          value,
          newConfigInput: newConfig.input,
          newConfigProperties: newConfig.properties,
          allProperties,
        });
        onPropertyChange(allProperties);
      }

      return newConfig;
    });
  };

  const renderFormField = (
    key: string,
    schema: any,
    value: any,
    path: string,
  ) => {
    const fieldPath = path ? `${path}.${key}` : key;

    // Handle drag and drop for form fields
    const handleDrop = (e: React.DragEvent) => {
      e.preventDefault();
      try {
        const data = JSON.parse(e.dataTransfer.getData("application/json"));
        if (data.type === "variable") {
          handleInputChange(fieldPath, data.variablePath);
        }
      } catch (error) {
        console.error("Failed to parse dropped data:", error);
      }
    };

    const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.currentTarget.classList.add(
        "ring-2",
        "ring-purple-500",
        "ring-opacity-50",
      );
    };

    const handleDragLeave = (e: React.DragEvent) => {
      e.currentTarget.classList.remove(
        "ring-2",
        "ring-purple-500",
        "ring-opacity-50",
      );
    };

    if (schema.type === "string") {
      if (schema.enum) {
        return (
          <select
            value={value || ""}
            onChange={(e) => handleInputChange(fieldPath, e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select...</option>
            {schema.enum.map((option: string) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        );
      } else {
        return (
          <div className="relative">
            <input
              type="text"
              value={value || ""}
              onChange={(e) => handleInputChange(fieldPath, e.target.value)}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              placeholder={
                schema.description || "Enter value or drag variable here"
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
            />
            {value && value.startsWith("{{") && value.endsWith("}}") && (
              <div className="absolute right-2 top-2 text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">
                Variable
              </div>
            )}
          </div>
        );
      }
    }

    if (schema.type === "number") {
      return (
        <div className="relative">
          <input
            type="text"
            value={value || ""}
            onChange={(e) => {
              const val = e.target.value;
              // Allow variable paths or numeric values
              if (val.startsWith("{{") && val.endsWith("}}")) {
                handleInputChange(fieldPath, val);
              } else {
                const numVal = parseFloat(val);
                handleInputChange(fieldPath, isNaN(numVal) ? val : numVal);
              }
            }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            placeholder={
              schema.description || "Enter number or drag variable here"
            }
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
          />
          {value &&
            typeof value === "string" &&
            value.startsWith("{{") &&
            value.endsWith("}}") && (
              <div className="absolute right-2 top-2 text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">
                Variable
              </div>
            )}
        </div>
      );
    }

    if (schema.type === "boolean") {
      return (
        <input
          type="checkbox"
          checked={value || false}
          onChange={(e) => handleInputChange(fieldPath, e.target.checked)}
          className="rounded border-gray-300 focus:ring-2 focus:ring-blue-500"
        />
      );
    }

    // Handle object type (like HTTP headers)
    if (schema.type === "object") {
      const objectValue = value || {};

      return (
        <div className="space-y-2">
          <div className="text-sm text-gray-600 mb-2">{schema.description}</div>
          <textarea
            value={
              typeof objectValue === "string"
                ? objectValue
                : JSON.stringify(objectValue, null, 2)
            }
            onChange={(e) => {
              try {
                const parsed = JSON.parse(e.target.value);
                handleInputChange(fieldPath, parsed);
              } catch {
                // If not valid JSON, store as string
                handleInputChange(fieldPath, e.target.value);
              }
            }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            placeholder="Enter JSON object or drag variable here"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all font-mono text-sm"
            rows={3}
          />
        </div>
      );
    }

    // Handle array of types (like HTTP body that can be string or object)
    if (Array.isArray(schema.type)) {
      const primaryType = schema.type[0]; // Use the first type as primary

      return (
        <div className="space-y-2">
          <div className="text-sm text-gray-600 mb-2">{schema.description}</div>
          <textarea
            value={
              typeof value === "object"
                ? JSON.stringify(value, null, 2)
                : value || ""
            }
            onChange={(e) => {
              const val = e.target.value;
              // Try to parse as JSON first, fallback to string
              try {
                const parsed = JSON.parse(val);
                handleInputChange(fieldPath, parsed);
              } catch {
                handleInputChange(fieldPath, val);
              }
            }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            placeholder="Enter text or JSON, or drag variable here"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all font-mono text-sm"
            rows={3}
          />
        </div>
      );
    }

    if (schema.type === "array" && schema.items) {
      const arrayValue = value || [];

      return (
        <div className="space-y-2">
          {arrayValue.map((item: any, index: number) => (
            <div key={index} className="border border-gray-200 rounded-md p-3">
              <div className="flex justify-between items-center mb-2">
                <span className="font-medium">Item {index + 1}</span>
                <button
                  type="button"
                  onClick={() => {
                    const newArray = arrayValue.filter(
                      (_: any, i: number) => i !== index,
                    );
                    handleInputChange(fieldPath, newArray);
                  }}
                  className="text-red-600 hover:text-red-800 text-sm"
                >
                  Remove
                </button>
              </div>
              {schema.items.properties &&
                Object.entries(schema.items.properties).map(
                  ([subKey, subSchema]: [string, any]) => (
                    <div key={subKey} className="mb-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        {subSchema.title || subKey}
                      </label>
                      {renderFormField(
                        subKey,
                        subSchema,
                        item[subKey],
                        `${fieldPath}.${index}`,
                      )}
                    </div>
                  ),
                )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const newItem = schema.items.properties
                ? Object.keys(schema.items.properties).reduce(
                    (acc: any, key: string) => {
                      acc[key] = "";
                      return acc;
                    },
                    {},
                  )
                : {};
              handleInputChange(fieldPath, [...arrayValue, newItem]);
            }}
            className="w-full px-3 py-2 border border-dashed border-gray-300 rounded-md text-gray-600 hover:border-gray-400 hover:text-gray-800"
          >
            Add Item
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="text-sm text-gray-600 mb-2">{schema.description}</div>
        <textarea
          value={
            typeof value === "object"
              ? JSON.stringify(value, null, 2)
              : value || ""
          }
          onChange={(e) => {
            const val = e.target.value;
            // Try to parse as JSON if it looks like JSON, otherwise treat as string
            if (val.trim().startsWith("{") || val.trim().startsWith("[")) {
              try {
                const parsed = JSON.parse(val);
                handleInputChange(fieldPath, parsed);
              } catch {
                handleInputChange(fieldPath, val);
              }
            } else {
              handleInputChange(fieldPath, val);
            }
          }}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          placeholder="Enter value or drag variable here"
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all font-mono text-sm"
          rows={2}
        />
      </div>
    );
  };

  const schema = nodeDefinition.schema;
  const inputSchema = schema.input;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold mb-4">
          Configure {nodeDefinition.title}
        </h3>

        {inputSchema?.properties && (
          <div className="space-y-4">
            <h4 className="font-medium text-gray-900">Input Configuration</h4>
            {Object.entries(inputSchema.properties).map(
              ([key, fieldSchema]: [string, any]) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {fieldSchema.title || key}
                    {inputSchema.required?.includes(key) && (
                      <span className="text-red-500 ml-1">*</span>
                    )}
                  </label>
                  {fieldSchema.description && (
                    <p className="text-xs text-gray-500 mb-2">
                      {fieldSchema.description}
                    </p>
                  )}
                  {renderFormField(
                    key,
                    fieldSchema,
                    config.input?.[key],
                    "input",
                  )}
                </div>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
