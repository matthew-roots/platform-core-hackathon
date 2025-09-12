import type { Step } from "./types";

// Mock step configurations - this will eventually come from an API
export const mockSteps: Record<string, Step> = {
  trigger: {
    id: "outlook-trigger",
    name: "Outlook Trigger",
    type: "trigger",
    description: "Configure Outlook email trigger settings",
    showInputsPanel: false,
    showOutputsPanel: false,
    stepSettingsConfig: {
      showExecuteButton: false,
      showAddParameterButton: false,
    },
    inputs: [
      {
        fieldName: "redirectUrl",
        type: "string",
        label: "OAuth Redirect URL",
        placeholder: "http://localhost:5678/rest/oauth2/credential/callback",
        required: true,
        copyable: true,
      },
      {
        fieldName: "authUrl",
        type: "string",
        label: "Authorization URL",
        placeholder:
          "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        required: true,
      },
      {
        fieldName: "accessTokenUrl",
        type: "string",
        label: "Access Token URL",
        placeholder:
          "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        required: true,
      },
      {
        fieldName: "clientId",
        type: "string",
        label: "Client ID",
        placeholder: "00001111-aaaa-2222-bbbb-3333cccc4444",
        required: true,
      },
      {
        fieldName: "folder",
        type: "string",
        label: "Folder",
        defaultValue: "Inbox",
        required: true,
      },
      {
        fieldName: "pollingInterval",
        type: "number",
        label: "Polling Interval",
        defaultValue: 5,
        min: 1,
        max: 60,
        required: true,
      },
    ],
  },
  case: {
    id: "conditional-switch",
    name: "Conditional: Case",
    type: "case",
    description: "Configure conditional branching",
    showInputsPanel: false,
    showOutputsPanel: false,
    stepSettingsConfig: {
      showExecuteButton: false,
      showAddParameterButton: false,
    },
    inputs: [
      {
        fieldName: "cases",
        type: "string",
        label: "Cases Configuration",
        placeholder: "Define cases and conditions here",
        required: true,
      },
    ],
  },
  igpt: {
    id: "igpt-extraction",
    name: "IGPT Data Extraction",
    type: "igpt",
    description: "Configure AI-powered data extraction",
    showInputsPanel: true,
    showOutputsPanel: true,
    stepSettingsConfig: {
      showExecuteButton: true,
      showAddParameterButton: false,
    },
    inputs: [
      {
        fieldName: "model",
        type: "string",
        label: "Model",
        defaultValue: "gpt-4",
        required: true,
      },
      {
        fieldName: "extractionPrompt",
        type: "textarea",
        label: "Extraction Prompt",
        placeholder: "Extract the following information from the document...",
        required: true,
        rows: 4,
      },
      {
        fieldName: "outputFormat",
        type: "string",
        label: "Output Format",
        defaultValue: "JSON",
        required: true,
      },
    ],
  },
  human: {
    id: "human-review",
    name: "Human Review",
    type: "human",
    description: "Configure human review settings",
    showInputsPanel: true,
    showOutputsPanel: false,
    stepSettingsConfig: {
      showExecuteButton: false,
      showAddParameterButton: false,
    },
    inputs: [
      {
        fieldName: "reviewerEmail",
        type: "string",
        label: "Reviewer Email",
        placeholder: "reviewer@company.com",
        required: true,
      },
      {
        fieldName: "approvalRequired",
        type: "checkbox",
        label: "Approval Required",
        defaultValue: true,
      },
      {
        fieldName: "timeoutDays",
        type: "number",
        label: "Timeout (Days)",
        defaultValue: 3,
        min: 1,
        max: 30,
        required: true,
      },
      {
        fieldName: "escalationEmail",
        type: "string",
        label: "Escalation Email",
        placeholder: "manager@company.com",
        required: false,
      },
    ],
  },
  http: {
    id: "http-request",
    name: "HTTP Request",
    type: "http",
    description: "Configure HTTP request settings",
    showInputsPanel: true,
    showOutputsPanel: true,
    stepSettingsConfig: {
      showExecuteButton: true,
      showAddParameterButton: true,
    },
    inputs: [
      {
        fieldName: "url",
        type: "string",
        label: "URL",
        placeholder: "https://api.example.com/endpoint",
        required: true,
      },
      {
        fieldName: "method",
        type: "string",
        label: "Method",
        defaultValue: "POST",
        required: true,
      },
      {
        fieldName: "timeout",
        type: "number",
        label: "Timeout (seconds)",
        defaultValue: 30,
        min: 1,
        max: 300,
        required: true,
      },
      {
        fieldName: "retries",
        type: "number",
        label: "Max Retries",
        defaultValue: 3,
        min: 0,
        max: 10,
        required: true,
      },
      {
        fieldName: "headers",
        type: "textarea",
        label: "Headers (JSON)",
        placeholder:
          '{"Content-Type": "application/json", "Authorization": "Bearer token"}',
        rows: 3,
        required: false,
      },
    ],
  },
};

// Utility function to get step configuration by node type
export function getStepByNodeType(nodeType: string): Step | null {
  return mockSteps[nodeType] || null;
}
