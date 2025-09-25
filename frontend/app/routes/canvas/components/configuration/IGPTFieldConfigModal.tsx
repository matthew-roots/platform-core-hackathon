import { useState } from "react";
import { X, Plus } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import {
  ModalOverlay,
  Modal,
  Dialog,
} from "@/components/application/modals/modal";

interface ValidationRule {
  name: string;
  condition: string;
  value?: string;
  severity: "error" | "warning" | "info";
  errorMessage: string;
}

interface ClassificationOption {
  name: string;
  description: string;
}

interface FieldConfiguration {
  key: string;
  description: string;
  field_type: "string" | "number" | "boolean" | "date";
  extractFromAllDocuments: boolean;
  confidenceThreshold: number;
  validationRules: ValidationRule[];
}

interface DocumentTypeConfiguration {
  enabled: boolean;
  extractFromAllDocuments: boolean;
  confidenceThreshold: number;
  classifications: ClassificationOption[];
  validationRules: ValidationRule[];
}

interface IGPTFieldConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  fieldConfig?: FieldConfiguration | null;
  onSave: (config: FieldConfiguration) => void;
  isDocumentType?: boolean;
  documentTypeConfig?: DocumentTypeConfiguration;
  onSaveDocumentType?: (config: DocumentTypeConfiguration) => void;
}

export function IGPTFieldConfigModal({
  isOpen,
  onClose,
  fieldConfig,
  onSave,
  isDocumentType = false,
  documentTypeConfig,
  onSaveDocumentType,
}: IGPTFieldConfigModalProps) {
  // Form state for regular fields
  const [fieldName, setFieldName] = useState(
    isDocumentType ? "Document Type" : fieldConfig?.key || "",
  );
  const [dataType, setDataType] = useState<
    "string" | "number" | "boolean" | "date" | "classification"
  >(isDocumentType ? "classification" : fieldConfig?.field_type || "string");
  const [extractFromAll, setExtractFromAll] = useState(
    fieldConfig?.extractFromAllDocuments ??
      documentTypeConfig?.extractFromAllDocuments ??
      true,
  );
  const [confidenceThreshold, setConfidenceThreshold] = useState(
    fieldConfig?.confidenceThreshold ??
      documentTypeConfig?.confidenceThreshold ??
      0.8,
  );

  // Classifications state (for Document Type)
  const [classifications, setClassifications] = useState<
    ClassificationOption[]
  >(
    documentTypeConfig?.classifications || [
      {
        name: "Auto Accident Claim",
        description: "body of email for auto accident",
      },
      { name: "Police Report", description: "report from the PD" },
      { name: "Damage Photos", description: "photos for damage of claim" },
      {
        name: "Medical Treatment Claim",
        description: "docs for medical claims",
      },
      {
        name: "Medical Records",
        description: "docs for medical records and reports",
      },
      { name: "Medical Invoice", description: "invoice for medical expenses" },
    ],
  );

  // Validation rules state
  const [validationRules, setValidationRules] = useState<ValidationRule[]>(
    fieldConfig?.validationRules ?? documentTypeConfig?.validationRules ?? [],
  );
  const [showAdvanced, setShowAdvanced] = useState(false);

  // New classification form
  const [newClassificationName, setNewClassificationName] = useState("");
  const [newClassificationDescription, setNewClassificationDescription] =
    useState("");

  // New validation rule form
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleCondition, setNewRuleCondition] = useState("is_null");
  const [newRuleValue, setNewRuleValue] = useState("");
  const [newRuleSeverity, setNewRuleSeverity] = useState<
    "error" | "warning" | "info"
  >("error");
  const [newRuleMessage, setNewRuleMessage] = useState("");

  const handleSave = () => {
    if (isDocumentType && onSaveDocumentType) {
      // Save document type configuration
      const config: DocumentTypeConfiguration = {
        enabled: true,
        extractFromAllDocuments: extractFromAll,
        confidenceThreshold,
        classifications,
        validationRules,
      };
      onSaveDocumentType(config);
    } else {
      // Save regular field configuration
      const config: FieldConfiguration = {
        key: fieldName,
        description: fieldName,
        field_type: dataType as "string" | "number" | "boolean" | "date",
        extractFromAllDocuments: extractFromAll,
        confidenceThreshold,
        validationRules,
      };
      onSave(config);
    }
    onClose();
  };

  const handleAddClassification = () => {
    if (newClassificationName && newClassificationDescription) {
      setClassifications([
        ...classifications,
        {
          name: newClassificationName,
          description: newClassificationDescription,
        },
      ]);
      setNewClassificationName("");
      setNewClassificationDescription("");
    }
  };

  const handleDeleteClassification = (index: number) => {
    setClassifications(classifications.filter((_, i) => i !== index));
  };

  const handleAddValidationRule = () => {
    if (newRuleName && newRuleMessage) {
      const rule: ValidationRule = {
        name: newRuleName,
        condition: newRuleCondition,
        value: newRuleValue || undefined,
        severity: newRuleSeverity,
        errorMessage: newRuleMessage,
      };
      setValidationRules([...validationRules, rule]);
      setNewRuleName("");
      setNewRuleCondition("is_null");
      setNewRuleValue("");
      setNewRuleSeverity("error");
      setNewRuleMessage("");
    }
  };

  const handleDeleteValidationRule = (index: number) => {
    setValidationRules(validationRules.filter((_, i) => i !== index));
  };

  if (!isOpen) return null;

  const title = isDocumentType
    ? "Configure Field: Document Type"
    : fieldConfig
      ? `Configure Field: ${fieldConfig.key}`
      : "Configure Field: New Field";

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onClose}
      isDismissable
      className="z-[1010]"
    >
      <Modal className="w-full max-w-2xl">
        <Dialog className="bg-white rounded-xl shadow-xl max-h-[85vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
              <p className="text-sm text-gray-600 mt-1">
                Set up field extraction settings, data validation rules, and
                review thresholds for this IGPT processing step.
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Content */}
          <div
            className="flex-1 overflow-y-auto p-6 space-y-6"
            style={{ maxHeight: "calc(85vh - 140px)" }}
          >
            {/* Field Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Field Name
              </label>
              <input
                type="text"
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                disabled={isDocumentType}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
                placeholder={
                  isDocumentType ? "Document Type" : "Enter field name"
                }
              />
            </div>

            {/* Data Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Data Type
              </label>
              <select
                value={dataType}
                onChange={(e) => setDataType(e.target.value as any)}
                disabled={isDocumentType}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
              >
                <option value="string">Text</option>
                <option value="number">Number</option>
                <option value="boolean">Boolean</option>
                <option value="date">Date</option>
                {isDocumentType && (
                  <option value="classification">Classification</option>
                )}
              </select>
            </div>

            {/* Extract from all documents toggle */}
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-gray-900">
                  Extract from all documents
                </div>
                <div className="text-sm text-gray-600 mt-1">
                  When enabled, this field will be extracted from the email body
                  AND each attachment. When disabled, the field will only be
                  extracted from the parent email.
                </div>
              </div>
              <button
                onClick={() => setExtractFromAll(!extractFromAll)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  extractFromAll ? "bg-blue-600" : "bg-gray-200"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    extractFromAll ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {/* Classifications (for Document Type only) */}
            {(isDocumentType || dataType === "classification") && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="text-sm font-medium text-gray-900">
                      Classifications
                    </div>
                    <div className="text-sm text-gray-600">
                      Define the possible classification values
                    </div>
                  </div>
                </div>

                {/* Existing Classifications */}
                <div className="space-y-2 mb-4">
                  {classifications.map((classification, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-900">
                          {classification.name}
                        </div>
                        <div className="text-sm text-gray-600">
                          {classification.description}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteClassification(index)}
                        className="ml-3 p-1 text-red-600 hover:text-red-800"
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add New Classification */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Classification type"
                      value={newClassificationName}
                      onChange={(e) => setNewClassificationName(e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    <input
                      type="text"
                      placeholder="e.g., Police Report"
                      value={newClassificationDescription}
                      onChange={(e) =>
                        setNewClassificationDescription(e.target.value)
                      }
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <button
                    onClick={handleAddClassification}
                    className="flex items-center gap-2 px-3 py-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Classification
                  </button>
                </div>
              </div>
            )}

            {/* Validations Section */}
            <div>
              <div className="mb-4">
                <div className="text-sm font-medium text-gray-900 mb-1">
                  Validations
                </div>
                <div className="text-sm text-gray-600">
                  Validations will be shown to the Reviewer when values fail to
                  meet criteria and will require action before proceeding.
                </div>
              </div>

              {/* Confidence Threshold */}
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-2">
                  <div className="text-sm font-medium text-gray-900">
                    Confidence Threshold
                  </div>
                  <div className="w-4 h-4 rounded-full bg-gray-200 flex items-center justify-center text-xs text-gray-600">
                    ?
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-sm text-gray-600">
                    0.0 (No threshold)
                  </div>
                  <div className="flex-1">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={confidenceThreshold}
                      onChange={(e) =>
                        setConfidenceThreshold(parseFloat(e.target.value))
                      }
                      className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider"
                    />
                  </div>
                  <div className="text-sm font-medium text-gray-900">
                    {Math.round(confidenceThreshold * 100)}%
                  </div>
                </div>
              </div>

              {/* Field Validation Rules */}
              <div>
                <div className="mb-3">
                  <div className="text-sm font-medium text-gray-900">
                    Field Validation Rules
                  </div>
                  <div className="text-sm text-gray-600">
                    Create rules to flag values that need reviewer attention
                  </div>
                </div>

                {/* Advanced Toggle */}
                <div className="flex items-center justify-between mb-4">
                  <button
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    className="text-sm text-gray-600 hover:text-gray-800"
                  >
                    Add New Validation Rule
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600">Advanced</span>
                    <button
                      onClick={() => setShowAdvanced(!showAdvanced)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        showAdvanced ? "bg-blue-600" : "bg-gray-200"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          showAdvanced ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Existing Validation Rules */}
                {validationRules.length > 0 && (
                  <div className="space-y-2 mb-4">
                    {validationRules.map((rule, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="text-sm font-medium text-gray-900">
                              {rule.name}
                            </div>
                            <div
                              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                                rule.severity === "error"
                                  ? "bg-red-100 text-red-700"
                                  : rule.severity === "warning"
                                    ? "bg-yellow-100 text-yellow-700"
                                    : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {rule.severity === "error"
                                ? "⚠️ Error - Requires action"
                                : rule.severity === "warning"
                                  ? "⚠️ Warning"
                                  : "ℹ️ Info"}
                            </div>
                          </div>
                          <div className="text-sm text-gray-600">
                            {rule.errorMessage}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeleteValidationRule(index)}
                          className="ml-3 p-1 text-red-600 hover:text-red-800"
                        >
                          🗑️
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add New Validation Rule Form */}
                {showAdvanced && (
                  <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="e.g., Valid Email Address"
                        value={newRuleName}
                        onChange={(e) => setNewRuleName(e.target.value)}
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <select
                        value={newRuleSeverity}
                        onChange={(e) =>
                          setNewRuleSeverity(e.target.value as any)
                        }
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="error">⚠️ Error - Requires action</option>
                        <option value="warning">⚠️ Warning</option>
                        <option value="info">ℹ️ Info</option>
                      </select>
                    </div>

                    <div>
                      <div className="text-sm font-medium text-gray-700 mb-1">
                        If the value...
                      </div>
                      <select
                        value={newRuleCondition}
                        onChange={(e) => setNewRuleCondition(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="is_null">Choose condition</option>
                        <option value="below_threshold">Below threshold</option>
                        <option value="equals">Equals</option>
                        <option value="not_equals">Not equals</option>
                        <option value="contains">Contains</option>
                        <option value="not_contains">Not contains</option>
                      </select>
                    </div>

                    <div>
                      <div className="text-sm font-medium text-gray-700 mb-1">
                        Error Message for Reviewer
                      </div>
                      <input
                        type="text"
                        placeholder="e.g., This doesn't look like a valid email address"
                        value={newRuleMessage}
                        onChange={(e) => setNewRuleMessage(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>

                    <button
                      onClick={handleAddValidationRule}
                      className="flex items-center gap-2 px-3 py-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Add Validation Rule
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between p-6 border-t border-gray-200">
            <div></div>
            <div className="flex items-center gap-3">
              <Button size="sm" color="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button size="sm" color="primary" onClick={handleSave}>
                Save Configuration
              </Button>
            </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
