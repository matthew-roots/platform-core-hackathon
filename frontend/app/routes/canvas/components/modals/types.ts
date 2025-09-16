export type InputFieldType = 'string' | 'number' | 'select' | 'checkbox' | 'radio' | 'range' | 'textarea' | 'datetime' | 'timezone' | 'cronExpression';

export interface InputField {
  fieldName: string;
  type: InputFieldType;
  label?: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string | number | boolean;
  options?: Array<{ label: string; value: string | number }>; // For select, radio, etc.
  min?: number; // For number, range
  max?: number; // For number, range
  rows?: number; // For textarea
  copyable?: boolean; // UI-only property for copy functionality
}

// Configuration for step settings panel rendering
export interface StepSettingsConfig {
  showExecuteButton?: boolean;
  showAddParameterButton?: boolean;
  customTabs?: Array<{
    id: string;
    label: string;
    fields?: string[]; // Field names that belong to this tab
  }>;
  customLayout?: 'default' | 'schedule' | 'http' | 'form'; // Predefined layouts
}

// Configuration for different panel types
export interface PanelConfig {
  inputs?: {
    showSearch?: boolean;
    categories?: Array<{
      name: string;
      items: Array<{ name: string; type: string }>;
    }>;
  };
  outputs?: {
    defaultTab?: 'schema' | 'json';
    showExecuteResults?: boolean;
  };
}

export interface Step {
  id: string;
  name: string;
  type: string; // e.g., 'trigger', 'http', 'igpt', 'human', 'schedule'
  description?: string;
  inputs: InputField[];
  showInputsPanel?: boolean;
  showOutputsPanel?: boolean;
  stepSettingsConfig?: StepSettingsConfig;
  panelConfig?: PanelConfig;
}

export interface StepConfigurationValues {
  [fieldName: string]: string | number | boolean;
}

export interface ValidationError {
  fieldName: string;
  message: string;
}

export interface StepConfigurationState {
  step: Step | null;
  values: StepConfigurationValues;
  errors: ValidationError[];
  isDirty: boolean;
  isLoading: boolean;
}
