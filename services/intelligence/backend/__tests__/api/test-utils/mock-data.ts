/**
 * Mock Data for API Tests
 * Reusable test data for intelligence service API tests
 */

import type {
  ProcessRequestDto,
  ProcessResponseDto,
  ProcessStreamChunkDto,
  SessionInfoResponseDto,
  CurrentWorkflowStateDto,
  WorkflowRevisionInfoDto
} from '@/dto';

export const TEST_ORGANIZATION_ID = 'test-organization-123';
export const TEST_USER_ID = 'test-user-123';
export const TEST_SESSION_ID = 'test-session-123';

export const mockWorkflowSpecification = {
  id: 'test-workflow',
  name: 'Test Workflow',
  version: '1.0.0',
  start: 'ValidateInput',
  states: [
    {
      name: 'ValidateInput',
      type: 'operation',
      actionMode: 'sequential',
      actions: [
        {
          name: 'validateRequest',
          functionRef: {
            refName: 'validateRequestFunction'
          }
        }
      ],
      transition: 'ProcessData'
    },
    {
      name: 'ProcessData',
      type: 'operation',
      actionMode: 'sequential',
      actions: [
        {
          name: 'processRequest',
          functionRef: {
            refName: 'processDataFunction'
          }
        }
      ],
      transition: 'SendResponse'
    },
    {
      name: 'SendResponse',
      type: 'operation',
      actionMode: 'sequential',
      actions: [
        {
          name: 'sendResponse',
          functionRef: {
            refName: 'sendResponseFunction'
          }
        }
      ],
      end: true
    }
  ],
  functions: [
    {
      name: 'validateRequestFunction',
      operation: 'http://example.com/validate'
    },
    {
      name: 'processDataFunction',
      operation: 'http://example.com/process'
    },
    {
      name: 'sendResponseFunction',
      operation: 'http://example.com/respond'
    }
  ]
};

export const mockCurrentWorkflowState: CurrentWorkflowStateDto = {
  workflowId: 'test-workflow-id',
  specification: mockWorkflowSpecification,
  versionInfo: {
    currentVersion: 1,
    hasUnsavedChanges: false,
    lastModified: new Date().toISOString(),
    changeHistory: []
  },
  lockInfo: {
    isLocked: false
  }
};

export const mockWorkflowRevision: WorkflowRevisionInfoDto = {
  version: 2,
  specification: {
    ...mockWorkflowSpecification,
    version: '1.1.0',
    states: [
      ...mockWorkflowSpecification.states.slice(0, 2),
      {
        name: 'ValidateBusinessRules',
        type: 'operation',
        actionMode: 'sequential',
        actions: [
          {
            name: 'validateRules',
            functionRef: {
              refName: 'validateBusinessRulesFunction'
            }
          }
        ],
        transition: 'SendResponse'
      },
      mockWorkflowSpecification.states[2]
    ],
    functions: [
      ...mockWorkflowSpecification.functions,
      {
        name: 'validateBusinessRulesFunction',
        operation: 'http://example.com/validate-rules'
      }
    ]
  },
  changes: [
    'Added ValidateBusinessRules state',
    'Updated ProcessData transition to ValidateBusinessRules',
    'Added validateBusinessRulesFunction'
  ],
  previousVersion: 1,
  isIncremental: true,
  createdAt: new Date().toISOString()
};

export const createMockProcessRequest = (overrides: Partial<ProcessRequestDto> = {}): ProcessRequestDto => ({
  session_id: TEST_SESSION_ID,
  organization_id: TEST_ORGANIZATION_ID,
  user_id: TEST_USER_ID,
  message: 'Create a workflow for data processing',
  conversation_step: 'initial',
  context: {},
  ...overrides
});

export const createMockProcessResponse = (overrides: Partial<ProcessResponseDto> = {}): ProcessResponseDto => ({
  message: 'I\'ve created a data processing workflow with validation, processing, and response steps.',
  action: 'create_workflow',
  conversation_context: {
    step: 'workflow_created',
    intent: 'create_workflow',
    confidence: 0.95
  },
  ready_to_deploy: true,
  workflowRevision: mockWorkflowRevision,
  ...overrides
});

export const createMockRefinementRequest = (overrides: Partial<ProcessRequestDto> = {}): ProcessRequestDto => ({
  session_id: TEST_SESSION_ID,
  organization_id: TEST_ORGANIZATION_ID,
  user_id: TEST_USER_ID,
  message: 'Add error handling to the workflow',
  conversation_step: 'refinement',
  context: {
    currentWorkflow: mockCurrentWorkflowState,
    refinementContext: {
      isIncremental: true,
      preserveExisting: true
    }
  },
  ...overrides
});

export const createMockStreamChunk = (overrides: Partial<ProcessStreamChunkDto> = {}): ProcessStreamChunkDto => ({
  delta: 'Adding error handling to your workflow...',
  content: 'I\'m adding comprehensive error handling to your workflow.',
  finished: false,
  action: 'refine_workflow',
  conversationContext: {
    step: 'refinement_in_progress',
    intent: 'refine_workflow',
    confidence: 0.9
  },
  readyToDeploy: false,
  type: 'progress',
  ...overrides
});

export const createMockSession = (overrides: Partial<SessionInfoResponseDto> = {}): SessionInfoResponseDto => ({
  session_id: TEST_SESSION_ID,
  created_at: new Date().toISOString(),
  last_activity: new Date().toISOString(),
  context: {
    conversation_step: 'initial',
    currentWorkflow: mockCurrentWorkflowState
  },
  message_count: 1,
  status: 'active',
  ...overrides
});

export const mockLLMResponse = {
  content: 'I\'ve analyzed your request and created a workflow with the following steps...',
  action: 'create_workflow',
  workflowRevision: mockWorkflowRevision,
  confidence: 0.95,
  conversationContext: {
    step: 'workflow_created',
    intent: 'create_workflow',
    confidence: 0.95
  }
};

export const mockStreamingLLMResponse = async function* (): AsyncGenerator<ProcessStreamChunkDto> {
  yield createMockStreamChunk({
    delta: 'Analyzing your request...',
    content: 'Analyzing your request...',
    finished: false,
    type: 'analysis'
  });

  yield createMockStreamChunk({
    delta: ' Creating workflow structure...',
    content: 'Analyzing your request... Creating workflow structure...',
    finished: false,
    type: 'generation'
  });

  yield createMockStreamChunk({
    delta: ' Finalizing workflow...',
    content: 'Analyzing your request... Creating workflow structure... Finalizing workflow...',
    finished: true,
    workflowRevision: mockWorkflowRevision,
    finishReason: 'completed',
    readyToDeploy: true,
    type: 'completion'
  });
};
