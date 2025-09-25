import React, { useState, useEffect } from "react";
import {
  ChevronRight,
  Plus,
  FilterLines,
  Edit01,
  Trash01,
} from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Table } from "@/components/application/table/table";
import { IGPTFieldConfigModal } from "../IGPTFieldConfigModal";

// Types for the extracted data structure
interface ExtractionResult {
  fieldName: string;
  value: string;
  confidenceScore: number;
}

interface DocumentResult {
  id: string;
  name: string;
  type: string;
  results: Record<string, ExtractionResult>;
}

interface FieldConfiguration {
  key: string;
  description: string;
  field_type: "string" | "number" | "boolean" | "date";
  extractFromAllDocuments: boolean;
  confidenceThreshold: number;
  validationRules: ValidationRule[];
}

interface ClassificationOption {
  name: string;
  description: string;
}

interface DocumentTypeConfiguration {
  enabled: boolean;
  extractFromAllDocuments: boolean;
  confidenceThreshold: number;
  classifications: ClassificationOption[];
  validationRules: ValidationRule[];
}

interface ValidationRule {
  name: string;
  condition: string;
  value?: string;
  severity: "error" | "warning" | "info";
  errorMessage: string;
}

interface IGPTConfigurationTableProps {
  isOpen: boolean;
  nodeConfig: {
    documentType?: DocumentTypeConfiguration;
    fields?: FieldConfiguration[];
  };
  onSave: (config: any) => void;
  onBack: () => void;
}

// Confidence badge component
const ConfidenceBadge: React.FC<{ confidence: number }> = ({ confidence }) => {
  const getConfidenceStyles = (confidence: number) => {
    if (confidence >= 0.9) {
      return {
        bg: "bg-green-50",
        border: "border-green-200",
        text: "text-green-700",
      };
    }
    if (confidence >= 0.7) {
      return {
        bg: "bg-yellow-50",
        border: "border-yellow-200",
        text: "text-yellow-700",
      };
    }
    return { bg: "bg-red-50", border: "border-red-200", text: "text-red-700" };
  };

  const styles = getConfidenceStyles(confidence);
  const percentage = Math.round(confidence * 100);

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles.bg} ${styles.border} ${styles.text}`}
    >
      {percentage}% confidence
    </span>
  );
};

export function IGPTConfigurationTable({
  isOpen,
  nodeConfig,
  onSave,
  onBack,
}: IGPTConfigurationTableProps) {
  const onClose = onBack;
  const [panelVisible, setPanelVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPanelVisible(true);
    } else {
      // Delay hiding to allow slide-down animation
      const timer = setTimeout(() => setPanelVisible(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // State for field configuration
  const [documentTypeConfig, setDocumentTypeConfig] =
    useState<DocumentTypeConfiguration>(
      nodeConfig.documentType || {
        enabled: true,
        extractFromAllDocuments: true,
        confidenceThreshold: 0.8,
        classifications: [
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
          {
            name: "Medical Invoice",
            description: "invoice for medical expenses",
          },
        ],
        validationRules: [],
      },
    );

  const [fields, setFields] = useState<FieldConfiguration[]>(
    nodeConfig.fields || [],
  );

  // State for UI
  const [showAddFieldModal, setShowAddFieldModal] = useState(false);
  const [editingField, setEditingField] = useState<FieldConfiguration | null>(
    null,
  );

  // Mock some results for demonstration
  const mockResults: DocumentResult[] = [
    {
      id: "1",
      name: "Auto_Accident_Report.eml",
      type: "message/rfc822",
      results: {
        "Document Type": {
          fieldName: "Document Type",
          value: "Auto Accident Claim",
          confidenceScore: 0.95,
        },
        "Claimant Name": {
          fieldName: "Claimant Name",
          value: "Sarah Johnson",
          confidenceScore: 0.95,
        },
        "Policy Number": {
          fieldName: "Policy Number",
          value: "AUTO-789456123",
          confidenceScore: 0.69,
        },
        "Date of Loss": {
          fieldName: "Date of Loss",
          value: "2024-03-15",
          confidenceScore: 0.62,
        },
      },
    },
    {
      id: "2",
      name: "Police_Report_A123.pdf",
      type: "application/pdf",
      results: {
        "Document Type": {
          fieldName: "Document Type",
          value: "Police Report",
          confidenceScore: 0.71,
        },
      },
    },
    {
      id: "3",
      name: "Vehicle_Damage_Photos.zip",
      type: "application/zip",
      results: {
        "Document Type": {
          fieldName: "Document Type",
          value: "Damage Photos",
          confidenceScore: 0.91,
        },
      },
    },
  ];

  // Create table columns from Document Type + Fields
  const tableColumns = [
    {
      key: "documentType",
      name: "Document Type",
      isDocumentType: true,
      confidenceThreshold: documentTypeConfig.confidenceThreshold,
    },
    ...fields.map((field) => ({
      key: field.key,
      name: field.description || field.key,
      isDocumentType: false,
      confidenceThreshold: field.confidenceThreshold,
    })),
  ];

  const handleSave = () => {
    const config = {
      documentType: documentTypeConfig,
      fields: fields,
    };
    onSave(config);
    onBack();
  };

  const handleAddField = () => {
    setEditingField(null);
    setShowAddFieldModal(true);
  };

  const handleEditField = (field: FieldConfiguration) => {
    setEditingField(field);
    setShowAddFieldModal(true);
  };

  const handleEditDocumentType = () => {
    const documentTypeField: FieldConfiguration = {
      key: "documentType",
      description: "Document Type Classification",
      field_type: "string",
      extractFromAllDocuments: documentTypeConfig.extractFromAllDocuments,
      confidenceThreshold: documentTypeConfig.confidenceThreshold,
      validationRules: documentTypeConfig.validationRules,
    };
    setEditingField(documentTypeField);
    setShowAddFieldModal(true);
  };

  const handleDeleteField = (fieldKey: string) => {
    setFields(fields.filter((f) => f.key !== fieldKey));
  };

  const handleFieldSave = (fieldConfig: FieldConfiguration) => {
    if (editingField) {
      // Update existing field
      setFields(
        fields.map((f) => (f.key === editingField.key ? fieldConfig : f)),
      );
    } else {
      // Add new field
      setFields([...fields, fieldConfig]);
    }
    setShowAddFieldModal(false);
    setEditingField(null);
  };

  // Don't render if not open
  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black transition-opacity duration-300 ${
          panelVisible ? "opacity-50" : "opacity-0"
        }`}
        onClick={onClose}
        style={{ zIndex: 1000 }}
      />

      {/* Slide-up panel */}
      <div
        className={`fixed inset-x-0 bottom-0 transition-transform duration-300 ease-out ${
          panelVisible ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ zIndex: 1001 }}
      >
        <div className="bg-white rounded-t-xl shadow-xl w-full max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header with breadcrumbs and add field button */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <button
                onClick={onBack}
                className="font-semibold text-gray-500 text-sm hover:text-gray-700 transition-colors"
              >
                Node Configuration
              </button>
              <ChevronRight className="h-2.5 w-2.5 text-gray-300" />
              <div className="font-semibold text-purple-700 text-sm">
                iGPT: Document Classification and Extraction - Field
                Configuration
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button
                size="sm"
                color="secondary"
                onClick={handleAddField}
                className="flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Field
              </Button>
              <Button
                size="sm"
                color="secondary"
                className="flex items-center gap-2"
              >
                <FilterLines className="w-4 h-4" />
                Filter Columns
              </Button>
            </div>
          </div>

          {/* Document upload area */}
          <div className="px-6 py-4 border-b border-gray-200">
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center bg-gray-50">
              <div className="text-gray-600 text-sm mb-2">
                Drag and drop documents here to test field extraction
              </div>
              <div className="text-gray-500 text-xs">
                Supported formats: EML, PDF, DOC, DOCX, XLS, XLSX, ZIP
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto">
            <div className="min-w-full">
              <Table size="sm">
                <Table.Header>
                  {/* Document Name Column */}
                  <Table.Head label="Document"></Table.Head>

                  {/* Dynamic Field Columns */}
                  {tableColumns.map((column) => (
                    <Table.Head key={column.key} label={column.name}>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          {column.isDocumentType ? (
                            <button
                              onClick={() => handleEditDocumentType()}
                              className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
                              title="Configure document type"
                            >
                              <Edit01 className="w-3 h-3" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() =>
                                  handleEditField(
                                    fields.find((f) => f.key === column.key)!,
                                  )
                                }
                                className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
                                title="Edit field"
                              >
                                <Edit01 className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => handleDeleteField(column.key)}
                                className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded"
                                title="Delete field"
                              >
                                <Trash01 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </Table.Head>
                  ))}
                </Table.Header>
                <Table.Body>
                  {mockResults.map((document) => (
                    <Table.Row key={document.id}>
                      {/* Document Name Cell */}
                      <Table.Cell>
                        <div className="flex items-center gap-3">
                          <div className="w-5 h-5 flex-shrink-0">📄</div>
                          <div>
                            <div className="font-medium text-gray-900 text-sm">
                              {document.name}
                            </div>
                            <div className="text-gray-500 text-xs">
                              {document.type}
                            </div>
                          </div>
                        </div>
                      </Table.Cell>

                      {/* Field Result Cells */}
                      {tableColumns.map((column) => (
                        <Table.Cell key={column.key}>
                          {document.results[column.name] ? (
                            <div className="space-y-1">
                              <div className="text-gray-900 text-sm font-medium">
                                {document.results[column.name].value}
                              </div>
                              <ConfidenceBadge
                                confidence={
                                  document.results[column.name].confidenceScore
                                }
                              />
                            </div>
                          ) : (
                            <div className="text-gray-400 text-sm">N/A</div>
                          )}
                        </Table.Cell>
                      ))}
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </div>
          </div>

          {/* Footer with Save/Cancel buttons */}
          <div className="flex items-center justify-between p-6 border-t border-gray-200 flex-shrink-0">
            <div>{/* Could add unsaved changes indicator here */}</div>
            <div className="flex items-center gap-3">
              <Button size="sm" color="secondary" onClick={onBack}>
                Cancel
              </Button>
              <Button size="sm" color="primary" onClick={handleSave}>
                Save Configuration
              </Button>
            </div>
          </div>

          {/* Field Configuration Modal */}
          {showAddFieldModal && (
            <IGPTFieldConfigModal
              isOpen={showAddFieldModal}
              onClose={() => {
                setShowAddFieldModal(false);
                setEditingField(null);
              }}
              fieldConfig={editingField || undefined}
              documentTypeConfig={documentTypeConfig}
              isDocumentType={editingField?.key === "documentType"}
              onSave={(config) => {
                if (editingField?.key === "documentType") {
                  setDocumentTypeConfig({
                    enabled: documentTypeConfig.enabled,
                    extractFromAllDocuments: config.extractFromAllDocuments,
                    confidenceThreshold: config.confidenceThreshold,
                    classifications: documentTypeConfig.classifications,
                    validationRules: config.validationRules,
                  });
                } else {
                  handleFieldSave(config);
                }
                setShowAddFieldModal(false);
                setEditingField(null);
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}
