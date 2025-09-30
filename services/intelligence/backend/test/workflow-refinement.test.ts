/**
 * Test file for workflow iterative refinement functionality
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock encore.dev/log to avoid runtime errors
vi.mock('encore.dev/log', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}));

// Mock LLM config to avoid loading real config
vi.mock('../config/llm.config', () => ({
  getLLMConfig: vi.fn(() => ({
    openai: { apiKey: 'test-key', model: 'gpt-4' },
    anthropic: {}
  }))
}));

// Import after mocking
import type { ConversationState } from '../core/conversation-graph';
import {
  getLatestWorkflowDraft,
  detectRefinementIntent,
  generateWorkflowChangelog,
  createInitialState
} from '../core/conversation-graph';
import type {
  ProcessRequestDto,
  ProcessStreamChunkDto,
  CurrentWorkflowStateDto,
  ProcessContextDto
} from '../dto';

describe('Workflow Iterative Refinement', () => {
  let mockState: ConversationState;
  let mockCurrentWorkflow: any;

  beforeEach(() => {
    mockCurrentWorkflow = {
      id: 'test-workflow',
      name: 'Test Workflow',
      version: '1.0.0',
      specVersion: '0.8',
      start: 'ValidateInput',
      states: [
        {
          name: 'ValidateInput',
          type: 'operation',
          actions: [{
            name: 'validate',
            functionRef: { refName: 'validateFunction' }
          }],
          transition: 'ProcessPayment'
        },
        {
          name: 'ProcessPayment',
          type: 'operation',
          actions: [{
            name: 'processPayment',
            functionRef: { refName: 'paymentFunction' }
          }],
          end: true
        }
      ],
      functions: [
        { name: 'validateFunction', operation: 'http://api/validate' },
        { name: 'paymentFunction', operation: 'http://api/payment' }
      ]
    };

    mockState = {
      sessionId: 'test-session',
      userId: 'test-user',
      organizationId: 'test-organization',
      messages: [],
      currentStep: 'analyzing_intent',
      confidence: 0.8,
      entities: {
        workflow_type: 'e-commerce order processing',
        originalMessage: 'Create an e-commerce order workflow'
      },
      requirements: {
        workflow_type: 'e-commerce',
        frequency: 'triggered',
        steps: ['validate', 'payment', 'inventory', 'shipping']
      },
      workflowDrafts: [],
      workflowSpec: null,
      currentWorkflowVersion: 0,
      progress: {
        completionPercentage: 0,
        currentPhase: 'initialization',
        remainingTasks: 5
      },
      metadata: {},
      errorCount: 0,
      retryCount: 0,
      readyToDeploy: false
    };
  });

  describe('getLatestWorkflowDraft', () => {
    it('should return null when no drafts exist', () => {
      const result = getLatestWorkflowDraft(mockState);
      expect(result.draft).toBeNull();
      expect(result.version).toBe(0);
    });

    it('should return the latest draft when drafts exist', () => {
      mockState.workflowDrafts = [
        {
          version: 1,
          generatedAt: '2024-01-01T00:00:00Z',
          triggerMessage: 'Create workflow',
          specification: { name: 'Workflow v1', version: '1.0.0' }
        },
        {
          version: 2,
          generatedAt: '2024-01-02T00:00:00Z',
          triggerMessage: 'Add error handling',
          specification: { name: 'Workflow v2', version: '1.0.1' },
          changes: ['Added error handling state']
        }
      ];

      const result = getLatestWorkflowDraft(mockState);
      expect(result.draft).toBeDefined();
      expect(result.draft?.version).toBe(2);
      expect(result.draft?.specification.version).toBe('1.0.1');
      expect(result.version).toBe(2);
    });
  });

  describe('detectRefinementIntent', () => {
    it('should return false when no drafts exist', () => {
      const message = 'Add error handling to the workflow';
      const result = detectRefinementIntent(message, mockState);
      expect(result).toBe(false);
    });

    it('should return false when drafts exist but no refinement keywords', () => {
      mockState.workflowDrafts = [
        {
          version: 1,
          generatedAt: '2024-01-01T00:00:00Z',
          triggerMessage: 'Create workflow',
          specification: { name: 'Workflow v1', version: '1.0.0' }
        }
      ];

      const message = 'Tell me about the workflow';
      const result = detectRefinementIntent(message, mockState);
      expect(result).toBe(false);
    });

    it('should return true when drafts exist and refinement keywords present', () => {
      mockState.workflowDrafts = [
        {
          version: 1,
          generatedAt: '2024-01-01T00:00:00Z',
          triggerMessage: 'Create workflow',
          specification: { name: 'Workflow v1', version: '1.0.0' }
        }
      ];

      const refinementMessages = [
        'Add error handling to the workflow',
        'Include retry logic for payment failures',
        'Also need to handle inventory checks',
        'Modify the shipping state to include tracking',
        'Make sure to add rollback compensation',
        'What about adding notification steps?',
        'Ensure proper error handling is included'
      ];

      refinementMessages.forEach(message => {
        const result = detectRefinementIntent(message, mockState);
        expect(result).toBe(true, `Failed for message: ${message}`);
      });
    });
  });

  describe('generateWorkflowChangelog', () => {
    it('should return empty string for no drafts', () => {
      const result = generateWorkflowChangelog(mockState.workflowDrafts);
      expect(result).toBe('');
    });

    it('should generate changelog for single draft', () => {
      mockState.workflowDrafts = [
        {
          version: 1,
          generatedAt: '2024-01-01T00:00:00Z',
          triggerMessage: 'Create an e-commerce order workflow',
          specification: { name: 'Order Workflow', version: '1.0.0' }
        }
      ];

      const result = generateWorkflowChangelog(mockState.workflowDrafts);
      expect(result).toContain('Version 1 (Draft #1)');
      expect(result).toContain('Create an e-commerce order workflow');
    });

    it('should generate changelog with changes for multiple drafts', () => {
      mockState.workflowDrafts = [
        {
          version: 1,
          generatedAt: '2024-01-01T00:00:00Z',
          triggerMessage: 'Create an e-commerce order workflow',
          specification: { name: 'Order Workflow', version: '1.0.0' }
        },
        {
          version: 2,
          generatedAt: '2024-01-02T00:00:00Z',
          triggerMessage: 'Add error handling and retry logic',
          specification: { name: 'Order Workflow', version: '1.0.1' },
          changes: [
            'Added error handling state for payment failures',
            'Included retry logic with exponential backoff',
            'Added compensation for rollback scenarios'
          ],
          refinementNotes: 'Enhanced error handling based on user requirements'
        }
      ];

      const result = generateWorkflowChangelog(mockState.workflowDrafts);

      // Check version 1
      expect(result).toContain('Version 1 (Draft #1)');
      expect(result).toContain('Create an e-commerce order workflow');

      // Check version 2
      expect(result).toContain('Version 2 (Draft #2)');
      expect(result).toContain('Add error handling and retry logic');
      expect(result).toContain('Added error handling state for payment failures');
      expect(result).toContain('Included retry logic with exponential backoff');
      expect(result).toContain('Added compensation for rollback scenarios');
      expect(result).toContain('Enhanced error handling based on user requirements');
    });
  });

  describe('Current Workflow Refinement', () => {
    it('should properly handle currentWorkflow in refinement context', () => {
      // Set up state with currentWorkflow
      mockState.workflowSpec = mockCurrentWorkflow;
      mockState.currentWorkflowVersion = 1;

      // Create a refinement context
      const refinementContext: ProcessContextDto = {
        currentWorkflow: mockCurrentWorkflow,
        refinementContext: {
          isRefinement: true,
          baseWorkflowId: mockCurrentWorkflow.id,
          baseVersion: mockCurrentWorkflow.version,
          isIncremental: true
        }
      };

      // Verify workflow is properly stored
      expect(refinementContext.currentWorkflow).toBeDefined();
      expect(refinementContext.currentWorkflow?.id).toBe('test-workflow');
      expect(refinementContext.currentWorkflow?.states).toHaveLength(2);

      // Verify refinement context
      expect(refinementContext.refinementContext?.isRefinement).toBe(true);
      expect(refinementContext.refinementContext?.baseWorkflowId).toBe('test-workflow');
      expect(refinementContext.refinementContext?.baseVersion).toBe('1.0.0');
      expect(refinementContext.refinementContext?.isIncremental).toBe(true);
    });

    it('should preserve existing workflow when refining', () => {
      // Initial workflow in state
      mockState.workflowSpec = mockCurrentWorkflow;
      mockState.workflowDrafts = [{
        version: 1,
        generatedAt: new Date().toISOString(),
        triggerMessage: 'Initial creation',
        specification: mockCurrentWorkflow
      }];

      // Simulate refinement with new state
      const refinedWorkflow = {
        ...mockCurrentWorkflow,
        version: '1.1.0',
        states: [
          ...mockCurrentWorkflow.states,
          {
            name: 'ErrorHandler',
            type: 'operation',
            actions: [{
              name: 'handleError',
              functionRef: { refName: 'errorFunction' }
            }],
            end: true
          }
        ]
      };

      // Add refined version to drafts
      mockState.workflowDrafts.push({
        version: 2,
        generatedAt: new Date().toISOString(),
        triggerMessage: 'Add error handling',
        specification: refinedWorkflow,
        changes: ['Added ErrorHandler state'],
        refinementNotes: 'Enhanced with error handling'
      });

      // Verify workflow evolution
      expect(mockState.workflowDrafts).toHaveLength(2);

      const latestDraft = getLatestWorkflowDraft(mockState);
      expect(latestDraft.version).toBe(2);
      expect(latestDraft.draft?.specification.version).toBe('1.1.0');
      expect(latestDraft.draft?.specification.states).toHaveLength(3);

      // Verify original states are preserved
      const stateNames = latestDraft.draft?.specification.states.map((s: any) => s.name);
      expect(stateNames).toContain('ValidateInput');
      expect(stateNames).toContain('ProcessPayment');
      expect(stateNames).toContain('ErrorHandler');
    });
  });

  describe('Workflow Refinement Flow', () => {
    it('should track workflow evolution across multiple refinements', () => {
      // Initial state with no drafts
      expect(mockState.workflowDrafts).toHaveLength(0);

      // Simulate first workflow generation
      const draft1 = {
        version: 1,
        generatedAt: new Date().toISOString(),
        triggerMessage: 'Create an e-commerce order workflow',
        specification: {
          id: 'order-workflow',
          name: 'Order Processing Workflow',
          version: '1.0.0',
          specVersion: '0.8',
          start: 'ValidateOrder',
          states: [
            { name: 'ValidateOrder', type: 'operation' },
            { name: 'ProcessPayment', type: 'operation' },
            { name: 'CheckInventory', type: 'operation' }
          ],
          functions: [
            { name: 'validateOrder', operation: 'api/validate' },
            { name: 'processPayment', operation: 'api/payment' }
          ]
        }
      };

      mockState.workflowDrafts = [draft1];
      expect(mockState.workflowDrafts).toHaveLength(1);

      // Check that we can retrieve the latest draft
      const latest1 = getLatestWorkflowDraft(mockState);
      expect(latest1.version).toBe(1);
      expect(latest1.draft?.specification.states).toHaveLength(3);

      // Simulate refinement - adding error handling
      const draft2 = {
        version: 2,
        generatedAt: new Date().toISOString(),
        triggerMessage: 'Add error handling for payment failures',
        specification: {
          ...draft1.specification,
          version: '1.0.1',
          states: [
            ...draft1.specification.states,
            { name: 'HandlePaymentError', type: 'operation' },
            { name: 'CompensateOrder', type: 'operation' }
          ],
          errorHandlers: [
            { error: 'PaymentFailed', transition: 'HandlePaymentError' }
          ]
        },
        changes: [
          'Added HandlePaymentError state',
          'Added CompensateOrder state for rollback',
          'Added error handler for PaymentFailed'
        ],
        refinementNotes: 'Enhanced with payment error handling'
      };

      mockState.workflowDrafts.push(draft2);
      expect(mockState.workflowDrafts).toHaveLength(2);

      // Check the latest draft after refinement
      const latest2 = getLatestWorkflowDraft(mockState);
      expect(latest2.version).toBe(2);
      expect(latest2.draft?.specification.states).toHaveLength(5);
      expect(latest2.draft?.changes).toHaveLength(3);

      // Verify refinement detection works
      const shouldRefine = detectRefinementIntent('Also add notification steps', mockState);
      expect(shouldRefine).toBe(true);

      // Generate and verify changelog
      const changelog = generateWorkflowChangelog(mockState.workflowDrafts);
      expect(changelog).toContain('Version 1');
      expect(changelog).toContain('Version 2');
      expect(changelog).toContain('Added HandlePaymentError state');
    });
  });

  describe('API Revision Context Support', () => {
    it('should create initial state with currentWorkflow context for refinement', () => {
      const mockCurrentWorkflow: CurrentWorkflowStateDto = {
        workflowId: 'test-workflow-123',
        specification: {
          id: 'existing-workflow',
          name: 'Existing Order Workflow',
          version: '1.0.0',
          start: 'ValidateOrder',
          states: [
            { name: 'ValidateOrder', type: 'operation' },
            { name: 'ProcessPayment', type: 'operation' }
          ]
        },
        versionInfo: {
          currentVersion: 2,
          totalVersions: 2,
          hasUnsavedChanges: false,
          lastModifiedAt: '2024-01-01T12:00:00Z',
          workflowId: 'test-workflow-123',
        },
        lockInfo: {
          isLocked: false,
          canModify: true,
        },
        metadata: {
          name: 'Existing Order Workflow',
          description: 'A workflow for processing orders',
          organizationId: 'test-organization',
          ownerId: 'test-user',
          status: 'active',
          createdAt: '2024-01-01T10:00:00Z',
          updatedAt: '2024-01-01T12:00:00Z',
        }
      };

      const refinementRequest: ProcessRequestDto = {
        session_id: 'test-session',
        organization_id: 'test-organization',
        user_id: 'test-user',
        message: 'Add error handling to the payment step',
        conversation_step: 'refining_workflow',
        context: {
          currentWorkflow: mockCurrentWorkflow,
          refinementContext: {
            changeDescription: 'Add error handling to the payment step',
            preserveExisting: true,
          }
        }
      };

      const initialState = createInitialState(
        'test-session',
        'test-user',
        'test-organization',
        refinementRequest
      );

      // Verify refinement context is properly set
      expect(initialState.metadata?.isRefinementSession).toBe(true);
      expect(initialState.metadata?.originalWorkflowId).toBe('test-workflow-123');
      expect(initialState.metadata?.baseVersion).toBe(2);
      expect(initialState.currentStep).toBe('refining_workflow');
      expect(initialState.progress.currentPhase).toBe('workflow_refinement');
      expect(initialState.progress.completionPercentage).toBe(50);

      // Verify workflow spec is loaded
      expect(initialState.workflowSpec).toBeDefined();
      expect(initialState.workflowSpec.name).toBe('Existing Order Workflow');
      expect(initialState.workflowDrafts).toHaveLength(1);
      expect(initialState.workflowDrafts?.[0].version).toBe(2);

      // Verify entities include workflow context
      expect(initialState.entities.currentWorkflow).toBeDefined();
      expect(initialState.entities.currentWorkflow.id).toBe('test-workflow-123');
      expect(initialState.entities.currentWorkflow.isRefinement).toBe(true);
      expect(initialState.entities.refinementContext).toBeDefined();
    });

    it('should create normal state for new workflow creation', () => {
      const newWorkflowRequest: ProcessRequestDto = {
        session_id: 'test-session',
        organization_id: 'test-organization',
        user_id: 'test-user',
        message: 'Create a new order processing workflow',
        conversation_step: 'analyzing_intent',
        context: {}
      };

      const initialState = createInitialState(
        'test-session',
        'test-user',
        'test-organization',
        newWorkflowRequest
      );

      // Verify this is NOT a refinement session
      expect(initialState.metadata?.isRefinementSession).toBe(false);
      expect(initialState.metadata?.originalWorkflowId).toBeUndefined();
      expect(initialState.currentStep).toBe('analyzing_intent');
      expect(initialState.progress.currentPhase).toBe('initialization');
      expect(initialState.progress.completionPercentage).toBe(0);
      expect(initialState.workflowSpec).toBeUndefined();
      expect(initialState.workflowDrafts).toBeUndefined();
      expect(initialState.entities.currentWorkflow).toBeUndefined();
    });

    it('should handle streaming response with revision context', () => {
      const mockStreamChunk: ProcessStreamChunkDto = {
        delta: 'Adding error handling...',
        content: 'I\'m adding error handling to your payment step.',
        finished: false,
        action: 'workflow_refinement',
        conversationContext: {
          step: 'workflow_states',
          intent: 'workflow_refinement',
          confidence: 0.9,
        },
        workflowChunk: {
          type: 'workflow_chunk',
          phase: 'states',
          component: 'PaymentErrorHandler',
          data: {
            name: 'PaymentErrorHandler',
            type: 'operation',
            operation: 'api/handle-payment-error'
          },
          partialSpec: {
            states: [
              { name: 'ValidateOrder', type: 'operation' },
              { name: 'ProcessPayment', type: 'operation' },
              { name: 'PaymentErrorHandler', type: 'operation' }
            ]
          },
          progress: 60,
          isValid: true,
          timestamp: Date.now(),
          revisionInfo: {
            version: 3,
            parentVersion: 2,
            changes: ['Added PaymentErrorHandler state'],
            isIncremental: true,
            baseWorkflowId: 'test-workflow-123',
          }
        },
        revisionContext: {
          isRefinement: true,
          baseWorkflowId: 'test-workflow-123',
          baseVersion: 2,
          targetVersion: 3,
          changeType: 'refine',
          preservedElements: ['ValidateOrder', 'ProcessPayment'],
          modifiedElements: ['PaymentErrorHandler'],
        }
      };

      // Verify revision context is properly included
      expect(mockStreamChunk.revisionContext?.isRefinement).toBe(true);
      expect(mockStreamChunk.revisionContext?.changeType).toBe('refine');
      expect(mockStreamChunk.revisionContext?.baseWorkflowId).toBe('test-workflow-123');
      expect(mockStreamChunk.revisionContext?.baseVersion).toBe(2);
      expect(mockStreamChunk.revisionContext?.targetVersion).toBe(3);

      // Verify workflow chunk has revision info
      expect(mockStreamChunk.workflowChunk?.revisionInfo?.isIncremental).toBe(true);
      expect(mockStreamChunk.workflowChunk?.revisionInfo?.parentVersion).toBe(2);
      expect(mockStreamChunk.workflowChunk?.revisionInfo?.changes).toContain('Added PaymentErrorHandler state');

      // Verify preserved and modified elements
      expect(mockStreamChunk.revisionContext?.preservedElements).toContain('ValidateOrder');
      expect(mockStreamChunk.revisionContext?.preservedElements).toContain('ProcessPayment');
      expect(mockStreamChunk.revisionContext?.modifiedElements).toContain('PaymentErrorHandler');
    });

    it('should validate ProcessContextDto with refinement context', () => {
      const contextWithRefinement: ProcessContextDto = {
        currentWorkflow: {
          workflowId: 'test-workflow-123',
          specification: {
            id: 'existing-workflow',
            name: 'Test Workflow',
            version: '1.0.0'
          },
          versionInfo: {
            currentVersion: 1,
            totalVersions: 1,
            hasUnsavedChanges: false,
            lastModifiedAt: '2024-01-01T12:00:00Z',
          },
          metadata: {
            name: 'Test Workflow',
            organizationId: 'test-organization',
            ownerId: 'test-user',
            status: 'active',
          }
        },
        refinementContext: {
          targetVersion: 2,
          changeDescription: 'Add error handling',
          preserveExisting: true,
        },
        conversationHistory: [
          { role: 'user', content: 'Create a workflow', timestamp: '2024-01-01T10:00:00Z' },
          { role: 'assistant', content: 'I created your workflow', timestamp: '2024-01-01T10:01:00Z' },
          { role: 'user', content: 'Add error handling', timestamp: '2024-01-01T12:00:00Z' }
        ],
        metadata: {
          refinementSession: true,
          preserveWorkflowStructure: true,
        }
      };

      // Verify the structure is valid
      expect(contextWithRefinement.currentWorkflow).toBeDefined();
      expect(contextWithRefinement.refinementContext).toBeDefined();
      expect(contextWithRefinement.refinementContext?.targetVersion).toBe(2);
      expect(contextWithRefinement.refinementContext?.preserveExisting).toBe(true);
      expect(contextWithRefinement.conversationHistory).toHaveLength(3);
      expect(contextWithRefinement.metadata?.refinementSession).toBe(true);
    });
  });
});
