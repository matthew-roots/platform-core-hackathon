import type { Step } from './types';

// Mock step configurations - this will eventually come from an API
export const mockSteps: Record<string, Step> = {
  'trigger': {
    id: 'outlook-trigger',
    name: 'Outlook Trigger',
    description: 'Configure Outlook email trigger settings',
    inputs: [
      {
        fieldName: 'redirectUrl',
        type: 'string',
        label: 'OAuth Redirect URL',
        placeholder: 'http://localhost:5678/rest/oauth2/credential/callback',
        required: true,
        copyable: true,
      },
      {
        fieldName: 'authUrl',
        type: 'string',
        label: 'Authorization URL',
        placeholder: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        required: true,
      },
      {
        fieldName: 'accessTokenUrl',
        type: 'string',
        label: 'Access Token URL',
        placeholder: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        required: true,
      },
      {
        fieldName: 'clientId',
        type: 'string',
        label: 'Client ID',
        placeholder: '00001111-aaaa-2222-bbbb-3333cccc4444',
        required: true,
      },
      {
        fieldName: 'folder',
        type: 'string',
        label: 'Folder',
        defaultValue: 'Inbox',
        required: true,
      },
      {
        fieldName: 'pollingInterval',
        type: 'number',
        label: 'Polling Interval',
        defaultValue: 5,
        min: 1,
        max: 60,
        required: true,
      },
    ],
  },
  'igpt': {
    id: 'igpt-extraction',
    name: 'IGPT Data Extraction',
    description: 'Configure AI-powered data extraction',
    inputs: [
      {
        fieldName: 'model',
        type: 'string',
        label: 'Model',
        defaultValue: 'gpt-4',
        required: true,
      },
      {
        fieldName: 'extractionPrompt',
        type: 'textarea',
        label: 'Extraction Prompt',
        placeholder: 'Extract the following information from the document...',
        required: true,
        rows: 4,
      },
      {
        fieldName: 'temperature',
        type: 'number',
        label: 'Temperature',
        defaultValue: 0.1,
        min: 0,
        max: 2,
        required: false,
      },
      {
        fieldName: 'outputFormat',
        type: 'string',
        label: 'Output Format',
        defaultValue: 'JSON',
        required: true,
      },
    ],
  },
  'human': {
    id: 'human-review',
    name: 'Human Review',
    description: 'Configure human review settings',
    inputs: [
      {
        fieldName: 'reviewerEmail',
        type: 'string',
        label: 'Reviewer Email',
        placeholder: 'reviewer@company.com',
        required: true,
      },
      {
        fieldName: 'approvalRequired',
        type: 'checkbox',
        label: 'Approval Required',
        defaultValue: true,
      },
      {
        fieldName: 'timeoutDays',
        type: 'number',
        label: 'Timeout (Days)',
        defaultValue: 3,
        min: 1,
        max: 30,
        required: true,
      },
      {
        fieldName: 'escalationEmail',
        type: 'string',
        label: 'Escalation Email',
        placeholder: 'manager@company.com',
        required: false,
      },
    ],
  },
  'http': {
    id: 'http-request',
    name: 'HTTP Request',
    description: 'Configure HTTP request settings',
    inputs: [
      {
        fieldName: 'url',
        type: 'string',
        label: 'URL',
        placeholder: 'https://api.example.com/endpoint',
        required: true,
      },
      {
        fieldName: 'method',
        type: 'string',
        label: 'Method',
        defaultValue: 'POST',
        required: true,
      },
      {
        fieldName: 'timeout',
        type: 'number',
        label: 'Timeout (seconds)',
        defaultValue: 30,
        min: 1,
        max: 300,
        required: true,
      },
      {
        fieldName: 'retries',
        type: 'number',
        label: 'Max Retries',
        defaultValue: 3,
        min: 0,
        max: 10,
        required: true,
      },
      {
        fieldName: 'headers',
        type: 'textarea',
        label: 'Headers (JSON)',
        placeholder: '{"Content-Type": "application/json", "Authorization": "Bearer token"}',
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
