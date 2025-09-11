import { useCallback } from "react";
import { Copy01 } from "@untitledui/icons";
import { Label } from "../../../../components/base/input/label";
import { HintText } from "../../../../components/base/input/hint-text";
import { Button } from "../../../../components/base/buttons/button";
import { useClipboard } from "../../../../hooks/use-clipboard";
import { cx } from "../../../../utils/cx";
import type { InputField, ValidationError } from "./types";

interface DynamicFieldProps {
  field: InputField;
  value: string | number | boolean;
  onChange: (value: string | number | boolean) => void;
  error?: ValidationError;
  copyable?: boolean;
}

export function DynamicField({
  field,
  value,
  onChange,
  error,
}: DynamicFieldProps) {
  const { copy, copied } = useClipboard();

  const handleCopy = useCallback(async () => {
    if (typeof value === "string") {
      await copy(value, field.fieldName);
    }
  }, [value, field.fieldName, copy]);

  const handleInputChange = useCallback(
    (inputValue: string) => {
      switch (field.type) {
        case "number":
          const numValue = parseFloat(inputValue);
          onChange(isNaN(numValue) ? "" : numValue);
          break;
        case "checkbox":
          onChange(inputValue === "true");
          break;
        default:
          onChange(inputValue);
      }
    },
    [field.type, onChange],
  );

  const renderInput = () => {
    switch (field.type) {
      case "string":
        return (
          <input
            type="text"
            placeholder={field.placeholder}
            value={String(value || "")}
            onChange={(e) => handleInputChange(e.target.value)}
            required={field.required}
            className={cx(
              "w-full px-3 py-2 border rounded-lg",
              "!bg-white !text-gray-900 border-gray-300",
              "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent",
              "placeholder:!text-gray-500",
              "disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed",
              error && "border-red-300 focus:ring-red-500",
            )}
          />
        );

      case "number":
        return (
          <input
            type="number"
            placeholder={field.placeholder}
            value={String(value || "")}
            onChange={(e) => handleInputChange(e.target.value)}
            required={field.required}
            className={cx(
              "w-full px-3 py-2 border rounded-lg",
              "!bg-white !text-gray-900 border-gray-300",
              "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent",
              "placeholder:!text-gray-500",
              "disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed",
              error && "border-red-300 focus:ring-red-500",
            )}
          />
        );

      case "textarea":
        return (
          <textarea
            placeholder={field.placeholder}
            value={String(value || "")}
            rows={field.rows || 3}
            className={cx(
              "w-full px-3 py-2 border rounded-lg resize-none",
              "!bg-white !text-gray-900 border-gray-300",
              "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent",
              "placeholder:!text-gray-500",
              "disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed",
              error && "border-red-300 focus:ring-red-500",
            )}
            onChange={(e) => handleInputChange(e.target.value)}
          />
        );

      case "checkbox":
        return (
          <div className="flex items-center">
            <input
              type="checkbox"
              checked={Boolean(value)}
              onChange={(e) => onChange(e.target.checked)}
              className="w-4 h-4 text-blue-600 !bg-white border-gray-300 rounded focus:ring-blue-500 focus:ring-2"
            />
            <span className="ml-2 text-sm !text-gray-900">{field.label}</span>
          </div>
        );

      default:
        return (
          <input
            type="text"
            placeholder={field.placeholder}
            value={String(value || "")}
            onChange={(e) => handleInputChange(e.target.value)}
            required={field.required}
            className={cx(
              "w-full px-3 py-2 border rounded-lg",
              "!bg-white !text-gray-900 border-gray-300",
              "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent",
              "placeholder:!text-gray-500",
              "disabled:bg-gray-50 disabled:text-gray-500 disabled:cursor-not-allowed",
              error && "border-red-300 focus:ring-red-500",
            )}
          />
        );
    }
  };

  const showCopyButton = field.copyable && field.type === "string" && value;

  return (
    <div className="space-y-2">
      {field.type !== "checkbox" && (
        <div className="flex items-center justify-between">
          <Label className="text-gray-900 font-medium">
            {field.label || field.fieldName}
            {field.required && <span className="text-red-500 ml-1">*</span>}
          </Label>
          {showCopyButton && (
            <Button
              color="secondary"
              size="sm"
              onClick={handleCopy}
              className="h-6 px-2 text-xs bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              <Copy01 className="w-3 h-3 mr-1" />
              {copied === field.fieldName ? "Copied!" : "Copy"}
            </Button>
          )}
        </div>
      )}

      {renderInput()}

      {error && (
        <HintText isInvalid className="text-red-600">
          {error.message}
        </HintText>
      )}
    </div>
  );
}
