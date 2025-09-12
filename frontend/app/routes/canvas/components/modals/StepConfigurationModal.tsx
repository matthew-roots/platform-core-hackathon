import { useCallback, useState, useMemo } from "react";
import { Form } from "react-router";
import { X } from "@untitledui/icons";
import {
  ModalOverlay,
  Modal,
  Dialog,
} from "../../../../components/application/modals/modal";
import { Button } from "../../../../components/base/buttons/button";
import { InputsPanel } from "./InputsPanel";
import { StepSettingsPanel } from "./StepSettingsPanel";
import { OutputsPanel } from "./OutputsPanel";
import type { Step, StepConfigurationValues, ValidationError } from "./types";
import { FileUploader } from "../FileUploader";
import { CustomNode } from "../nodes";

interface StepConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  step: Step | null;
  initialValues?: StepConfigurationValues;
  nodeId: string | null;
  currentNode: CustomNode | null | undefined;
}

export function StepConfigurationModal({
  isOpen,
  onClose,
  step,
  initialValues = {},
  nodeId,
  currentNode,
}: StepConfigurationModalProps) {
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [values, setValues] = useState<StepConfigurationValues>(initialValues);

  // Update values when initialValues change (when modal opens with different node)
  useMemo(() => {
    setValues(initialValues);
    setErrors([]);
  }, [initialValues]);

  // Derive dirty state from comparing current values with initial values
  const isDirty = useMemo(() => {
    if (!step) return false;

    return step.inputs.some((input) => {
      const currentValue = values[input.fieldName];
      const initialValue = initialValues[input.fieldName];
      return String(currentValue) !== String(initialValue);
    });
  }, [step, values, initialValues]);

  const handleFieldChange = useCallback(
    (fieldName: string, value: string | number | boolean) => {
      setValues((prev) => ({
        ...prev,
        [fieldName]: value,
      }));

      // Clear errors for this field
      setErrors((prev) =>
        prev.filter((error) => error.fieldName !== fieldName),
      );
    },
    [],
  );

  const validateForm = useCallback((): ValidationError[] => {
    if (!step) return [];

    const validationErrors: ValidationError[] = [];

    step.inputs.forEach((input) => {
      const value = values[input.fieldName];

      // Required field validation
      if (input.required && (!value || value === "")) {
        validationErrors.push({
          fieldName: input.fieldName,
          message: `${input.label || input.fieldName} is required`,
        });
      }

      // Type-specific validation
      if (value && input.type === "number") {
        const numValue =
          typeof value === "number" ? value : parseFloat(String(value));
        if (isNaN(numValue)) {
          validationErrors.push({
            fieldName: input.fieldName,
            message: `${input.label || input.fieldName} must be a valid number`,
          });
        } else {
          if (input.min !== undefined && numValue < input.min) {
            validationErrors.push({
              fieldName: input.fieldName,
              message: `${input.label || input.fieldName} must be at least ${
                input.min
              }`,
            });
          }
          if (input.max !== undefined && numValue > input.max) {
            validationErrors.push({
              fieldName: input.fieldName,
              message: `${input.label || input.fieldName} must be at most ${
                input.max
              }`,
            });
          }
        }
      }
    });

    return validationErrors;
  }, [step, values]);

  const handleCancel = useCallback(() => {
    if (isDirty) {
      const shouldDiscard = window.confirm(
        "You have unsaved changes. Are you sure you want to close without saving?",
      );
      if (!shouldDiscard) return;
    }
    onClose();
  }, [isDirty, onClose]);

  const getFieldError = useCallback(
    (fieldName: string) => {
      return errors.find((error) => error.fieldName === fieldName);
    },
    [errors],
  );

  if (!isOpen || !step || !nodeId) return null;

  // Determine which panels to show
  const showInputsPanel = step.showInputsPanel || false;
  const showOutputsPanel = step.showOutputsPanel || false;
  const showStepSettingsPanel = true; // Always show step settings

  // Calculate grid columns based on visible panels
  const panelCount = [
    showInputsPanel,
    showStepSettingsPanel,
    showOutputsPanel,
  ].filter(Boolean).length;
  const gridCols =
    panelCount === 1
      ? "grid-cols-1"
      : panelCount === 2
      ? "grid-cols-2"
      : "grid-cols-3";

  // Calculate modal width based on panel count
  const modalWidth =
    panelCount === 1
      ? "max-w-2xl" // ~600px
      : panelCount === 2
      ? "max-w-5xl" // ~1024px
      : "max-w-8xl"; // ~1750px

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onClose}>
      <Modal className="flex justify-center">
        <Dialog className={`w-full ${modalWidth}`}>
          <Form
            method="post"
            onSubmit={(e) => {
              const validationErrors = validateForm();
              if (validationErrors.length > 0) {
                e.preventDefault();
                setErrors(validationErrors);
                return;
              }
            }}
            className="h-full w-full"
          >
            <input type="hidden" name="intent" value="saveConfig" />
            <input type="hidden" name="nodeId" value={nodeId} />

            {/* Hidden form inputs for all step configuration fields */}
            {step.inputs.map((input) => (
              <input
                key={input.fieldName}
                type="hidden"
                name={`config_${input.fieldName}`}
                value={String(values[input.fieldName] || "")}
              />
            ))}

            <div className="bg-white rounded-xl shadow-xl h-[850px] flex flex-col w-full overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    {step.name}
                  </h2>
                  {step.description && (
                    <p className="text-sm text-gray-600 mt-1">
                      {step.description}
                    </p>
                  )}
                </div>
                <Button
                  color="secondary"
                  size="sm"
                  onClick={handleCancel}
                  className="p-2 bg-white hover:bg-gray-50 border border-gray-300"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>

              {/* Three Panel Layout */}
              <div className={`grid ${gridCols} flex-1 min-h-0`}>
                {/* Inputs Panel */}
                {showInputsPanel && (
                  <div className="border-r border-gray-200 overflow-auto">
                    <InputsPanel
                      inputs={[]} // This will be populated with available inputs from workflow
                      values={values}
                      onFieldChange={handleFieldChange}
                      getFieldError={getFieldError}
                    />
                  </div>
                )}

                {/* Step Settings Panel */}
                <div
                  className={
                    showOutputsPanel
                      ? "border-r border-gray-200 overflow-auto"
                      : "overflow-auto"
                  }
                >
                  <StepSettingsPanel
                    stepName={step.name}
                    stepType={step.type}
                    stepDescription={step.description}
                    inputs={step.inputs}
                    values={values}
                    onFieldChange={handleFieldChange}
                    getFieldError={getFieldError}
                    nodeId={nodeId}
                    config={step.stepSettingsConfig}
                    step={step}
                    currentNode={currentNode}
                  />
                </div>

                {/* Outputs Panel */}
                {showOutputsPanel && (
                  <div className="overflow-auto">
                    <OutputsPanel
                      outputs={undefined} // This will be populated with step outputs
                      stepName={step.name}
                    />
                  </div>
                )}
              </div>

              {/* File Uploader */}
              {step.type === "trigger" && (
                <div className="px-6 pt-3 pb-1 border-t-2 border-gray-200 shadow-sm flex items-center justify-center">
                  <FileUploader />
                </div>
              )}

              {/* Footer */}
              <div className="flex items-center justify-between p-6 border-t border-gray-200 flex-shrink-0">
                <div>
                  {isDirty && (
                    <span className="text-sm text-amber-600">
                      You have unsaved changes
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    color="secondary"
                    onClick={handleCancel}
                    className="bg-white hover:bg-gray-50 border border-gray-300"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    color="primary"
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                    onClick={(e: React.MouseEvent) => {
                      const validationErrors = validateForm();
                      if (validationErrors.length > 0) {
                        e.preventDefault();
                        setErrors(validationErrors);
                        return;
                      }
                    }}
                  >
                    Save
                  </Button>
                </div>
              </div>
            </div>
          </Form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
