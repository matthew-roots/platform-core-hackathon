import type {
  InputField,
  StepConfigurationValues,
  ValidationError,
} from "./types";

interface InputsPanelProps {
  inputs: InputField[];
  values: StepConfigurationValues;
  onFieldChange: (fieldName: string, value: string | number | boolean) => void;
  getFieldError: (fieldName: string) => ValidationError | undefined;
}

export function InputsPanel({
  inputs,
  values,
  onFieldChange,
  getFieldError,
}: InputsPanelProps) {
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          INPUTS
        </h3>
      </div>

      {/* Search */}
      <div className="p-4 border-b border-gray-200">
        <p className="text-sm text-gray-500">
          All outputs from previous workflow steps
        </p>
        <p className="text-xs text-gray-500">
          Drag any variable to use as input
        </p>
        <div className="relative mt-3">
          <input
            name="inputs_search"
            type="text"
            placeholder="Search..."
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Available Inputs */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-4">
          {/* Webhook Section */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-4 h-4 bg-gray-400 rounded"></div>
              <span className="text-sm font-medium text-gray-700">Webhook</span>
              <span className="text-xs text-gray-500">2 items</span>
            </div>
            <div className="ml-6 space-y-1">
              <div className="flex items-center justify-between py-1">
                <span className="text-sm text-gray-600">id</span>
                <span className="text-xs text-gray-400">string</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-sm text-gray-600">name</span>
                <span className="text-xs text-gray-400">string</span>
              </div>
            </div>
          </div>

          {/* Other Available Inputs sections can be added here */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">
              Other Available Inputs
            </h4>
            <div className="space-y-2">
              <div className="text-sm text-gray-500">
                Environment Variables • 14 items
              </div>
              <div className="text-sm text-gray-500">Secrets • 6 items</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
