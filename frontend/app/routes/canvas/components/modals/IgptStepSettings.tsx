import { DynamicField } from "./DynamicField";
import type {
  InputField,
  StepConfigurationValues,
  ValidationError,
} from "./types";

interface IgptStepSettingsProps {
  inputs: InputField[];
  values: StepConfigurationValues;
  onFieldChange: (fieldName: string, value: string | number | boolean) => void;
  getFieldError: (fieldName: string) => ValidationError | undefined;
  nodeId: string;
}

export function IgptStepSettings({
  inputs,
  values,
  onFieldChange,
  getFieldError,
  nodeId,
}: IgptStepSettingsProps) {
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          Step Settings
        </h3>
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

      {/* AI Configuration */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-6">
          {/* AI Model Configuration */}
          <div className="p-4 bg-blue-50 rounded-lg">
            <h4 className="text-sm font-medium text-gray-900 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
              AI Model Configuration
            </h4>

            {/* Model Selection */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Model
              </label>
              <select
                value={String(values.model) || "gpt-4"}
                onChange={(e) => onFieldChange("model", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="gpt-4">GPT-4</option>
                <option value="gpt-4-turbo">GPT-4 Turbo</option>
                <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
                <option value="claude-3-opus">Claude 3 Opus</option>
                <option value="claude-3-sonnet">Claude 3 Sonnet</option>
              </select>
            </div>

            {/* Temperature */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Temperature: {Number(values.temperature) || 0.1}
              </label>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={Number(values.temperature) || 0.1}
                onChange={(e) =>
                  onFieldChange("temperature", parseFloat(e.target.value))
                }
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>Focused (0)</span>
                <span>Balanced (1)</span>
                <span>Creative (2)</span>
              </div>
            </div>
          </div>

          {/* Extraction Configuration */}
          <div className="p-4 bg-green-50 rounded-lg">
            <h4 className="text-sm font-medium text-gray-900 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 bg-green-500 rounded-full"></span>
              Data Extraction
            </h4>

            {/* Output Format */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Output Format
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onFieldChange("outputFormat", "JSON")}
                  className={`px-3 py-1 text-sm rounded-md border ${
                    values.outputFormat === "JSON"
                      ? "bg-blue-100 border-blue-300 text-blue-700"
                      : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => onFieldChange("outputFormat", "XML")}
                  className={`px-3 py-1 text-sm rounded-md border ${
                    values.outputFormat === "XML"
                      ? "bg-blue-100 border-blue-300 text-blue-700"
                      : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  XML
                </button>
                <button
                  type="button"
                  onClick={() => onFieldChange("outputFormat", "CSV")}
                  className={`px-3 py-1 text-sm rounded-md border ${
                    values.outputFormat === "CSV"
                      ? "bg-blue-100 border-blue-300 text-blue-700"
                      : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  CSV
                </button>
              </div>
            </div>
          </div>

          {/* Standard Input Fields */}
          {inputs.map((input) => (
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
        </div>
      </div>
    </div>
  );
}
