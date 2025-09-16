import { useState } from "react";
import { DynamicField } from "./DynamicField";
import type {
  InputField,
  StepConfigurationValues,
  ValidationError,
} from "./types";

interface HttpStepSettingsProps {
  inputs: InputField[];
  values: StepConfigurationValues;
  onFieldChange: (fieldName: string, value: string | number | boolean) => void;
  getFieldError: (fieldName: string) => ValidationError | undefined;
  nodeId: string;
}

export function HttpStepSettings({
  inputs,
  values,
  onFieldChange,
  getFieldError,
  nodeId,
}: HttpStepSettingsProps) {
  const [activeTab, setActiveTab] = useState("parameters");

  // Group fields by tab based on field names
  const parameterFields = inputs.filter(
    (field) =>
      !["headers", "body", "content-type"].includes(
        field.fieldName.toLowerCase(),
      ),
  );
  const headerFields = inputs.filter((field) =>
    field.fieldName.toLowerCase().includes("header"),
  );
  const bodyFields = inputs.filter(
    (field) =>
      field.fieldName.toLowerCase().includes("body") ||
      field.fieldName.toLowerCase().includes("content"),
  );

  const tabs = [
    { id: "parameters", label: "Parameters", fields: parameterFields },
    { id: "headers", label: "Headers", fields: headerFields },
    { id: "body", label: "Body", fields: bodyFields },
  ];

  const activeTabData = tabs.find((tab) => tab.id === activeTab);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          Step Settings
        </h3>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <nav className="flex space-x-8 px-4" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-3 px-1 border-b-2 font-medium text-sm ${
                activeTab === tab.id
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Execute Button */}
      <div className="p-4 border-b border-gray-200">
        <button
          type="button"
          className="w-full bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-md text-sm"
        >
          Execute
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-6">
          {/* Add Parameter Button for Parameters tab */}
          {activeTab === "parameters" && (
            <button
              type="button"
              className="flex items-center gap-2 text-blue-600 hover:text-blue-700 text-sm font-medium"
            >
              <span className="text-lg">+</span>
              Add Parameter
            </button>
          )}

          {/* Dynamic Fields for active tab */}
          {activeTabData?.fields.map((input) => (
            <div key={input.fieldName}>
              <DynamicField
                field={input}
                value={values[input.fieldName] || ""}
                onChange={(value) => onFieldChange(input.fieldName, value)}
                error={getFieldError(input.fieldName)}
                copyable={input.copyable}
              />
            </div>
          ))}

          {/* Custom content for specific tabs */}
          {activeTab === "headers" && headerFields.length === 0 && (
            <div className="text-sm text-gray-500">
              <p>Configure HTTP headers for your request.</p>
              <button
                type="button"
                className="mt-2 text-blue-600 hover:text-blue-700"
              >
                + Add Header
              </button>
            </div>
          )}

          {activeTab === "body" && bodyFields.length === 0 && (
            <div className="text-sm text-gray-500">
              <p>Configure the request body.</p>
              <div className="mt-2 space-y-2">
                <button
                  type="button"
                  className="block text-blue-600 hover:text-blue-700"
                >
                  + Add JSON Body
                </button>
                <button
                  type="button"
                  className="block text-blue-600 hover:text-blue-700"
                >
                  + Add Form Data
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
