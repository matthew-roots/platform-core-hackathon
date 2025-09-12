import { HttpStepSettings } from "./HttpStepSettings";
import { ScheduleStepSettings } from "./ScheduleStepSettings";
import { IgptStepSettings } from "./IgptStepSettings";
import { DefaultStepSettings } from "./DefaultStepSettings";
import type {
  InputField,
  StepConfigurationValues,
  ValidationError,
  StepSettingsConfig,
  Step,
} from "./types";
import { CaseStepSettings } from "./CaseStepSettings";
import { CustomNode } from "../nodes";

interface StepSettingsPanelProps {
  step: Step;
  stepName: string;
  stepType: string; // e.g., 'http', 'schedule', 'igpt', etc.
  stepDescription?: string;
  inputs: InputField[];
  values: StepConfigurationValues;
  onFieldChange: (fieldName: string, value: string | number | boolean) => void;
  getFieldError: (fieldName: string) => ValidationError | undefined;
  nodeId: string;
  config?: StepSettingsConfig;
  currentNode?: CustomNode | null | undefined;
}

export function StepSettingsPanel({
  step,
  stepName,
  stepType,
  stepDescription,
  inputs,
  values,
  onFieldChange,
  getFieldError,
  nodeId,
  config,
  currentNode,
}: StepSettingsPanelProps) {
  // Render the appropriate component based on step type
  switch (stepType) {
    case "http":
    case "https":
      return (
        <HttpStepSettings
          inputs={inputs}
          values={values}
          onFieldChange={onFieldChange}
          getFieldError={getFieldError}
          nodeId={nodeId}
        />
      );

    case "schedule":
    case "trigger":
      return (
        <ScheduleStepSettings
          inputs={inputs}
          values={values}
          onFieldChange={onFieldChange}
          getFieldError={getFieldError}
          nodeId={nodeId}
        />
      );

    case "igpt":
    case "ai":
      return (
        <IgptStepSettings
          inputs={inputs}
          values={values}
          onFieldChange={onFieldChange}
          getFieldError={getFieldError}
          nodeId={nodeId}
        />
      );
    case "case":
      return (
        <CaseStepSettings
          step={step}
          inputs={inputs}
          values={values}
          onFieldChange={onFieldChange}
          getFieldError={getFieldError}
          nodeId={nodeId}
          currentNode={currentNode}
        />
      );

    default:
      return (
        <DefaultStepSettings
          inputs={inputs}
          values={values}
          onFieldChange={onFieldChange}
          getFieldError={getFieldError}
          nodeId={nodeId}
          config={config}
        />
      );
  }
}
