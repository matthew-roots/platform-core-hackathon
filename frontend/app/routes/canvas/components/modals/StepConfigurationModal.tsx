import { useCallback, useState, useEffect } from "react";
import { X } from "@untitledui/icons";
import {
  ModalOverlay,
  Modal,
  Dialog,
} from "../../../../components/application/modals/modal";
import { Button } from "../../../../components/base/buttons/button";
import { DynamicField } from "./DynamicField";
import type { Step, StepConfigurationValues, ValidationError } from "./types";

interface StepConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  step: Step | null;
  initialValues?: StepConfigurationValues;
  onSave: (values: StepConfigurationValues) => void;
}

export function StepConfigurationModal({
  isOpen,
  onClose,
  step,
  initialValues = {},
  onSave,
}: StepConfigurationModalProps) {
  const [values, setValues] = useState<StepConfigurationValues>(initialValues);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  // Reset state when step changes or modal opens
  useEffect(() => {
    if (isOpen && step) {
      const defaultValues: StepConfigurationValues = {};
      step.inputs.forEach((input) => {
        defaultValues[input.fieldName] =
          initialValues[input.fieldName] ?? input.defaultValue ?? "";
      });
      setValues(defaultValues);
      setErrors([]);
      setIsDirty(false);
    }
  }, [isOpen, step, initialValues]);

  const handleFieldChange = useCallback(
    (fieldName: string, value: string | number | boolean) => {
      setValues((prev) => ({ ...prev, [fieldName]: value }));
      setIsDirty(true);

      // Clear error for this field if it exists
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

  const handleSave = useCallback(() => {
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSave(values);
    onClose();
  }, [validateForm, values, onSave, onClose]);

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

  if (!isOpen || !step) return null;

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onClose}>
      <Modal className="flex justify-center">
        <Dialog className="w-full max-w-[600px]">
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
                className="p-2 bg-white hover:bg-gray-50 hover:text-gray-700 border border-gray-300"
                title="Close"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {step.inputs.map((input) => (
                <DynamicField
                  key={input.fieldName}
                  field={input}
                  value={values[input.fieldName] || ""}
                  onChange={(value) =>
                    handleFieldChange(input.fieldName, value)
                  }
                  error={getFieldError(input.fieldName)}
                  copyable={input.copyable}
                />
              ))}
            </div>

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
                  color="secondary"
                  onClick={handleCancel}
                  className="bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-700 border-none"
                >
                  Cancel
                </Button>
                <Button
                  color="primary"
                  onClick={handleSave}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Save
                </Button>
              </div>
            </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
