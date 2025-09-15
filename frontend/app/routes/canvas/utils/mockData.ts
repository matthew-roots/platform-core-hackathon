import { createNodeData, CustomNode } from "../components/nodes";
import { type NodeCategory } from "../types";

export const initialMockNodes: CustomNode[] = [
  {
    id: "1",
    type: "trigger",
    position: { x: 100, y: 100 },
    data: createNodeData("trigger", "Outlook Trigger", { id: "1" }),
  },
  {
    id: "2",
    type: "igpt",
    position: { x: 400, y: 100 },
    data: createNodeData("igpt", "IGPT: Data Extraction", {
      id: "2",
      isDraft: true,
    }),
  },
  {
    id: "3",
    type: "human",
    position: { x: 700, y: 100 },
    data: createNodeData("human", "Human Review", { id: "3" }),
  },
  {
    id: "4",
    type: "http",
    position: { x: 1000, y: 100 },
    data: createNodeData("http", "HTTP: Submit Claim", { id: "4" }),
  },
];

// Node categories for the sidepanel

export const nodeCategories: NodeCategory[] = [
  {
    id: "triggers",
    title: "Triggers",
    icon: "Zap", // Lightning bolt for triggers
    nodes: [
      {
        id: "email-received",
        type: "trigger",
        title: "Email Received",
        description: "Starts workflow on email",
        icon: "Mail01",
      },
      {
        id: "scheduled",
        type: "trigger",
        title: "Scheduled",
        description: "Recurring schedule trigger",
        icon: "Clock",
      },
      {
        id: "webhook",
        type: "trigger",
        title: "Webhook",
        description: "HTTP request trigger",
        icon: "Webhook",
      },
      {
        id: "sftp-upload",
        type: "trigger",
        title: "SFTP Upload",
        description: "File upload trigger",
        icon: "Upload01",
      },
    ],
  },
  {
    id: "data",
    title: "Data",
    icon: "Database01", // Database icon for data
    nodes: [
      {
        id: "data-mapper",
        type: "igpt",
        title: "Data Mapper",
        description: "Transform JSON objects",
        icon: "RefreshCcw01",
      },
      {
        id: "parse-json-xml",
        type: "igpt",
        title: "Parse JSON/XML",
        description: "Parse structured data",
        icon: "FileCode01",
      },
    ],
  },
  {
    id: "logic",
    title: "Logic",
    icon: "GitBranch01", // Branch icon for logic
    nodes: [
      {
        id: "if",
        type: "igpt",
        title: "If",
        description: "Conditional branching",
        icon: "HelpCircle",
      },
      {
        id: "case",
        type: "case",
        title: "Case",
        description: "Multiple condition branches",
        icon: "Shuffle01",
      },
      {
        id: "for-each-loop",
        type: "igpt",
        title: "For Each Loop",
        description: "Iterate over arrays",
        icon: "Repeat01",
      },
      {
        id: "sleep",
        type: "igpt",
        title: "Sleep",
        description: "Pause workflow execution",
        icon: "PauseCircle",
      },
      {
        id: "try-catch",
        type: "igpt",
        title: "Try/Catch",
        description: "Error handling block",
        icon: "Shield01",
      },
    ],
  },
  {
    id: "idp",
    title: "IDP",
    icon: "FileText", // Document icon for IDP
    nodes: [
      {
        id: "document-ocr",
        type: "igpt",
        title: "Document OCR",
        description: "Extract text from documents",
        icon: "ScanLine",
      },
      {
        id: "classify-document",
        type: "igpt",
        title: "Classify Document",
        description: "AI document categorization",
        icon: "ClipboardList",
      },
      {
        id: "extract-with-generic-ai",
        type: "igpt",
        title: "Extract with Generic AI",
        description: "AI data extraction",
        icon: "Brain01",
      },
      {
        id: "form-1500-extractor",
        type: "igpt",
        title: "Form 1500 Extractor",
        description: "Healthcare form extraction",
        icon: "Heart",
      },
      {
        id: "invoice-extractor",
        type: "igpt",
        title: "Invoice Extractor",
        description: "Extract invoice data",
        icon: "Receipt",
      },
    ],
  },
];

export const initialMockEdges = [
  {
    id: "e1-2",
    source: "1",
    target: "2",
    animated: true,
  },
  {
    id: "e2-3",
    source: "2",
    target: "3",
    animated: true,
  },
  {
    id: "e3-4",
    source: "3",
    target: "4",
    animated: true,
  },
];

export const mockDSL = {
  do: [
    {
      ocr_step: {
        call: "ocr:1.0.0",
        with: {
          file_url: "${ $file.publicUrl }",
        },
        output: {
          as: {
            file_ocr_results: "${ . }",
          },
        },
        metadata: {
          type: "module",
        },
      },
    },
    {
      store_ocr_results: {
        set: {
          ocr_data: "${ .file_ocr_results }",
        },
      },
    },
    {
      classification_step: {
        call: "llm_extraction:1.0.0",
        with: {
          json_files: "${ .ocr_data }",
          prompt:
            "Classify whether this document is a police report or a medical invoice",
          fields: [
            {
              key: "category",
              description:
                "The category of the document. Randomly choose between 'police_report' and 'medical_invoice'",
              field_type: "string",
            },
          ],
        },
        output: {
          as: {
            classification_results: "${ . }",
          },
        },
        metadata: {
          type: "module",
        },
      },
    },
    {
      conditional_switch: {
        switch: [
          {
            police_report_case: {
              when: '${ .classification_results.extracted_data.extracted_fields.category == "police_report" }',
              then: "police_report_extraction",
            },
          },
          {
            medical_invoice_case: {
              when: '${ .classification_results.extracted_data.extracted_fields.category == "medical_invoice" }',
              then: "medical_invoice_extraction",
            },
          },
          {
            default: {
              then: "continue",
            },
          },
        ],
      },
    },
    {
      police_report_extraction: {
        call: "llm_extraction:1.0.0",
        with: {
          json_files: "${ .ocr_data }",
          prompt: "Extract the following information from this police report",
          fields: [
            {
              key: "date",
              description: "The date of the police report",
              field_type: "string",
            },
          ],
        },
        output: {
          as: {
            extraction_results: "${ . }",
          },
        },
        metadata: {
          type: "module",
        },
      },
    },
    {
      medical_invoice_extraction: {
        call: "llm_extraction:1.0.0",
        with: {
          json_files: "${ .ocr_data }",
          prompt: "Extract the following information from this medical invoice",
          fields: [
            {
              key: "amount",
              description: "The amount related to the medical invoice",
              field_type: "string",
            },
          ],
        },
        output: {
          as: {
            extraction_results: "${ . }",
          },
        },
      },
    },
    {
      duplicateClaimCheck: {
        call: "http",
        with: {
          method: "post",
          endpoint: "https://postman-echo.com/post",
          headers: {
            step: "duplicateClaimCheck",
          },
        },
      },
    },
  ],
};
