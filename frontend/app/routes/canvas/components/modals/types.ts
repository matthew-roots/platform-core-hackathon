export type InputFieldType = 'string' | 'number' | 'select' | 'checkbox' | 'radio' | 'range' | 'textarea';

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

export interface Step {
  id: string;
  name: string;
  description?: string;
  inputs: InputField[];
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
