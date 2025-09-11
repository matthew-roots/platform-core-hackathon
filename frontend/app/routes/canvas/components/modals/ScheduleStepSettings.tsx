import { DynamicField } from "./DynamicField";
import type {
  InputField,
  StepConfigurationValues,
  ValidationError,
} from "./types";

interface ScheduleStepSettingsProps {
  inputs: InputField[];
  values: StepConfigurationValues;
  onFieldChange: (fieldName: string, value: string | number | boolean) => void;
  getFieldError: (fieldName: string) => ValidationError | undefined;
  nodeId: string;
}

export function ScheduleStepSettings({
  inputs,
  values,
  onFieldChange,
  getFieldError,
  nodeId,
}: ScheduleStepSettingsProps) {
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          Step Settings
        </h3>
      </div>

      {/* Schedule-specific content */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-6">
          {/* Schedule configuration fields */}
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

          {/* Schedule-specific UI elements */}
          <div className="mt-6 p-4 bg-gray-50 rounded-lg">
            <h4 className="text-sm font-medium text-gray-900 mb-2">
              Retry Settings
            </h4>
            <div className="space-y-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(values.retryOnFail)}
                  onChange={(e) =>
                    onFieldChange("retryOnFail", e.target.checked)
                  }
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Retry on Fail</span>
              </label>

              {values.retryOnFail && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Max Tries
                    </label>
                    <input
                      type="number"
                      value={Number(values.maxTries) || 3}
                      onChange={(e) =>
                        onFieldChange("maxTries", parseInt(e.target.value))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      min={1}
                      max={10}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Wait Between Tries (ms)
                    </label>
                    <input
                      type="number"
                      value={Number(values.waitBetweenTries) || 1000}
                      onChange={(e) =>
                        onFieldChange(
                          "waitBetweenTries",
                          parseInt(e.target.value),
                        )
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      min={100}
                      step={100}
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Error handling */}
          <div className="p-4 bg-gray-50 rounded-lg">
            <h4 className="text-sm font-medium text-gray-900 mb-2">On Error</h4>
            <select
              value={String(values.onError) || "stopWorkflow"}
              onChange={(e) => onFieldChange("onError", e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="stopWorkflow">Stop Workflow</option>
              <option value="continue">Continue</option>
              <option value="retry">Retry</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
