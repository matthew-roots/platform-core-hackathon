import { useCallback, useState, useMemo } from "react";
import { Form } from "react-router";
import { X } from "@untitledui/icons";
import {
  ModalOverlay,
  Modal,
  Dialog,
} from "../../../../components/application/modals/modal";
import { Button } from "../../../../components/base/buttons/button";
import { DynamicField } from "./DynamicField";
import type { Step, StepConfigurationValues, ValidationError } from "./types";
import { FileUploader } from "../FileUploader";

interface StepConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  step: Step | null;
  initialValues?: StepConfigurationValues;
  nodeId: string | null;
}

export function StepConfigurationModal({
  isOpen,
  onClose,
  step,
  initialValues = {},
  nodeId,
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

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onClose}>
      <Modal className="flex justify-center">
        <Dialog className="w-full max-w-[560px]">
          <div className="bg-white rounded-xl shadow-xl max-h-[90vh] flex flex-col w-full">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  {step.name} Configuration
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

            {/* Form Content */}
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
            >
              <input type="hidden" name="intent" value="saveConfig" />
              <input type="hidden" name="nodeId" value={nodeId} />

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {step.inputs.map((input) => (
                  <div key={input.fieldName}>
                    <DynamicField
                      field={input}
                      value={values[input.fieldName] || ""}
                      onChange={(value) =>
                        handleFieldChange(input.fieldName, value)
                      }
                      error={getFieldError(input.fieldName)}
                      copyable={input.copyable}
                    />
                    {/* Hidden form input for React Router Form */}
                    <input
                      type="hidden"
                      name={`config_${input.fieldName}`}
                      value={String(values[input.fieldName] || "")}
                    />
                  </div>
                ))}
              </div>
              <FileUploader />
              {/* Footer */}
              <div className="flex items-center justify-between p-6 border-t border-gray-200">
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
                  >
                    Save
                  </Button>
                </div>
              </div>
            </Form>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
