import { DynamicField } from "./DynamicField";
import type {
  InputField,
  StepConfigurationValues,
  ValidationError,
  StepSettingsConfig,
} from "./types";

interface DefaultStepSettingsProps {
  inputs: InputField[];
  values: StepConfigurationValues;
  onFieldChange: (fieldName: string, value: string | number | boolean) => void;
  getFieldError: (fieldName: string) => ValidationError | undefined;
  nodeId: string;
  config?: StepSettingsConfig;
}

export function DefaultStepSettings({
  inputs,
  values,
  onFieldChange,
  getFieldError,
  nodeId,
  config = {},
}: DefaultStepSettingsProps) {
  const { showExecuteButton = false, showAddParameterButton = false } = config;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          Step Settings
        </h3>
      </div>

      {/* Execute Button */}
      {showExecuteButton && (
        <div className="p-4 border-b border-gray-200">
          <button
            type="button"
            className="w-full bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-md text-sm"
          >
            Execute
          </button>
        </div>
      )}

      {/* Form Fields */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-6">
          {/* Add Parameter Button */}
          {showAddParameterButton && (
            <button
              type="button"
              className="flex items-center gap-2 text-blue-600 hover:text-blue-700 text-sm font-medium"
            >
              <span className="text-lg">+</span>
              Add Parameter
            </button>
          )}

          {/* Dynamic Fields */}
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
