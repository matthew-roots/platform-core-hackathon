/**
 * Process Endpoint API Integration Tests
 * Tests the main /intelligence/process endpoint for workflow refinement
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { processRequest, processStreamingRequest } from '@/routes/process.routes';
import { SessionService } from '@/services/session.service';
import { getIntelligenceService } from '@/services/intelligence.service';
import type {
  ProcessRequestDto,
  ProcessResponseDto,
  ProcessStreamChunkDto
} from '@/dto';
import {
  createMockProcessRequest,
  createMockProcessResponse,
  createMockRefinementRequest,
  createMockStreamChunk,
  createMockSession,
  mockCurrentWorkflowState,
  mockWorkflowRevision,
  TEST_ORGANIZATION_ID,
  TEST_USER_ID,
  TEST_SESSION_ID
} from './test-utils/mock-data';

// Mock the intelligence service
vi.mock('@/services/intelligence.service', () => ({
  getIntelligenceService: vi.fn()
}));

// Mock the session service
vi.mock('@/services/session.service', () => ({
  SessionService: vi.fn()
}));

describe('Process Endpoint API Integration Tests', () => {
  let mockIntelligenceService: any;
  let mockSessionService: any;

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup mock session service
    mockSessionService = {
      getSession: vi.fn(),
      createSession: vi.fn(),
      updateSession: vi.fn(),
      updateActivity: vi.fn()
    };
    (SessionService as any).mockImplementation(() => mockSessionService);

    // Setup mock intelligence service
    mockIntelligenceService = {
      processRequest: vi.fn(),
      processStreamingRequest: vi.fn()
    };
    (getIntelligenceService as any).mockReturnValue(mockIntelligenceService);
  });

  describe('POST /intelligence/process', () => {
    it('should process initial workflow creation request', async () => {
      // Arrange
      const request = createMockProcessRequest({
        message: 'Create a workflow for processing customer orders',
        conversation_step: 'initial'
      });

      const expectedResponse = createMockProcessResponse({
        message: 'I\'ve created a customer order processing workflow with validation, payment, and fulfillment steps.',
        action: 'create_workflow'
      });

      mockSessionService.getSession.mockResolvedValue(null);
      mockSessionService.createSession.mockResolvedValue(createMockSession());
      mockIntelligenceService.processRequest.mockResolvedValue(expectedResponse);

      // Act
      const response = await processRequest(request);

      // Assert
      expect(response).toBeDefined();
      expect(response.action).toBe('create_workflow');
      expect(response.workflowRevision).toBeDefined();
      expect(response.conversation_context.confidence).toBeGreaterThan(0.9);
      expect(response.ready_to_deploy).toBe(true);

      // Verify service calls
      expect(mockSessionService.createSession).toHaveBeenCalledWith(
        TEST_SESSION_ID,
        TEST_ORGANIZATION_ID,
        TEST_USER_ID,
        {}
      );
      expect(mockIntelligenceService.processRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          session_id: TEST_SESSION_ID,
          message: request.message,
          conversation_step: 'initial'
        })
      );
    });

    it('should preserve existing workflow steps during refinement', async () => {
      // Arrange
      const existingSession = createMockSession({
        context: {
          conversation_step: 'workflow_created',
          currentWorkflow: mockCurrentWorkflowState
        }
      });

      const refinementRequest = createMockRefinementRequest({
        message: 'Add error handling to all steps',
        conversation_step: 'refinement'
      });

      const refinementResponse = createMockProcessResponse({
        message: 'I\'ve added comprehensive error handling to your workflow while preserving all existing steps.',
        action: 'refine_workflow',
        workflowRevision: {
          ...mockWorkflowRevision,
          specification: {
            ...mockWorkflowRevision.specification,
            states: [
              // Verify original states are preserved
              {
                name: 'ValidateInput',
                type: 'operation',
                actionMode: 'sequential',
                onErrors: [{ errorRef: 'ValidationError', transition: 'HandleValidationError' }],
                actions: mockCurrentWorkflowState.specification.states[0].actions,
                transition: 'ProcessData'
              },
              {
                name: 'ProcessData',
                type: 'operation',
                actionMode: 'sequential',
                onErrors: [{ errorRef: 'ProcessingError', transition: 'HandleProcessingError' }],
                actions: mockCurrentWorkflowState.specification.states[1].actions,
                transition: 'SendResponse'
              },
              {
                name: 'SendResponse',
                type: 'operation',
                actionMode: 'sequential',
                onErrors: [{ errorRef: 'ResponseError', transition: 'HandleResponseError' }],
                actions: mockCurrentWorkflowState.specification.states[2].actions,
                end: true
              },
              // Error handling states added
              {
                name: 'HandleValidationError',
                type: 'operation',
                actionMode: 'sequential',
                actions: [{ name: 'logError', functionRef: { refName: 'logErrorFunction' } }],
                end: true
              },
              {
                name: 'HandleProcessingError',
                type: 'operation',
                actionMode: 'sequential',
                actions: [{ name: 'logError', functionRef: { refName: 'logErrorFunction' } }],
                end: true
              },
              {
                name: 'HandleResponseError',
                type: 'operation',
                actionMode: 'sequential',
                actions: [{ name: 'logError', functionRef: { refName: 'logErrorFunction' } }],
                end: true
              }
            ]
          },
          changes: [
            'Added error handling to ValidateInput state',
            'Added error handling to ProcessData state',
            'Added error handling to SendResponse state',
            'Added HandleValidationError state',
            'Added HandleProcessingError state',
            'Added HandleResponseError state',
            'Added logErrorFunction'
          ]
        }
      });

      mockSessionService.getSession.mockResolvedValue(existingSession);
      mockIntelligenceService.processRequest.mockResolvedValue(refinementResponse);

      // Act
      const response = await processRequest(refinementRequest);

      // Assert
      expect(response).toBeDefined();
      expect(response.action).toBe('refine_workflow');
      expect(response.workflowRevision).toBeDefined();

      const states = response.workflowRevision!.specification.states;

      // Verify original states are preserved
      const originalStateNames = mockCurrentWorkflowState.specification.states.map(s => s.name);
      originalStateNames.forEach(stateName => {
        expect(states.some(s => s.name === stateName)).toBe(true);
      });

      // Verify new error handling states were added
      expect(states.some(s => s.name === 'HandleValidationError')).toBe(true);
      expect(states.some(s => s.name === 'HandleProcessingError')).toBe(true);
      expect(states.some(s => s.name === 'HandleResponseError')).toBe(true);

      // Verify changes were documented
      expect(response.workflowRevision!.changes).toBeDefined();
      expect(response.workflowRevision!.changes!.length).toBeGreaterThan(0);

      // Verify version incremented
      expect(response.workflowRevision!.version).toBe(2);
    });

    it('should handle multiple sequential refinements', async () => {
      // Arrange
      const refinements = [
        { message: 'Add logging to all steps', expectedAction: 'refine_workflow' },
        { message: 'Add parallel processing for independent tasks', expectedAction: 'refine_workflow' },
        { message: 'Include monitoring and metrics collection', expectedAction: 'refine_workflow' }
      ];

      let currentVersion = 1;
      let currentStates = mockCurrentWorkflowState.specification.states;
      let sessionContext = { currentWorkflow: mockCurrentWorkflowState };

      for (const refinement of refinements) {
        const request = createMockRefinementRequest({
          message: refinement.message,
          context: { currentWorkflow: { ...mockCurrentWorkflowState, versionInfo: { currentVersion } } }
        });

        // Simulate added states for each refinement
        const newStates = [
          ...currentStates,
          {
            name: `NewState_v${currentVersion + 1}`,
            type: 'operation',
            actionMode: 'sequential',
            actions: [{ name: 'newAction', functionRef: { refName: 'newFunction' } }],
            end: true
          }
        ];

        const response = createMockProcessResponse({
          action: refinement.expectedAction,
          workflowRevision: {
            version: currentVersion + 1,
            specification: {
              ...mockWorkflowRevision.specification,
              states: newStates
            },
            changes: [`Added functionality for: ${refinement.message}`],
            previousVersion: currentVersion,
            isIncremental: true,
            createdAt: new Date().toISOString()
          }
        });

        mockSessionService.getSession.mockResolvedValue(createMockSession({ context: sessionContext }));
        mockIntelligenceService.processRequest.mockResolvedValue(response);

        // Act
        const result = await processRequest(request);

        // Assert
        expect(result.action).toBe(refinement.expectedAction);
        expect(result.workflowRevision!.version).toBe(currentVersion + 1);

        // Verify all original states are still present
        const resultStateNames = result.workflowRevision!.specification.states.map(s => s.name);
        currentStates.forEach(state => {
          expect(resultStateNames).toContain(state.name);
        });

        // Update for next iteration
        currentVersion++;
        currentStates = newStates;
        sessionContext = { currentWorkflow: { ...mockCurrentWorkflowState, versionInfo: { currentVersion } } };
      }

      // Final verification
      expect(currentVersion).toBe(4); // 1 initial + 3 refinements
    });

    it('should handle error gracefully and preserve workflow state', async () => {
      // Arrange
      const request = createMockRefinementRequest({
        message: 'Do something impossible that will cause an error',
        context: { currentWorkflow: mockCurrentWorkflowState }
      });

      const errorResponse: ProcessResponseDto = {
        message: 'I encountered an issue with your request. Your existing workflow remains unchanged.',
        action: 'error',
        conversation_context: {
          step: 'error',
          intent: 'unknown',
          confidence: 0.1
        },
        ready_to_deploy: false,
        workflowRevision: {
          ...mockWorkflowRevision,
          version: 1, // Same version - no changes made
          specification: mockCurrentWorkflowState.specification,
          changes: []
        }
      };

      mockSessionService.getSession.mockResolvedValue(createMockSession({
        context: { currentWorkflow: mockCurrentWorkflowState }
      }));
      mockIntelligenceService.processRequest.mockResolvedValue(errorResponse);

      // Act
      const response = await processRequest(request);

      // Assert
      expect(response.action).toBe('error');
      expect(response.workflowRevision!.version).toBe(1); // No version increment
      expect(response.ready_to_deploy).toBe(false);

      // Verify original workflow is preserved
      const originalStateNames = mockCurrentWorkflowState.specification.states.map(s => s.name);
      const responseStateNames = response.workflowRevision!.specification.states.map(s => s.name);
      expect(responseStateNames).toEqual(originalStateNames);
    });

    it('should validate organization access', async () => {
      // Mock auth data with different organization
      vi.mocked(require('~encore/auth').getAuthData).mockReturnValue({
        userID: TEST_USER_ID,
        organizationID: 'different-organization',
        roles: ['user']
      });

      const request = createMockProcessRequest();

      // Act & Assert
      await expect(processRequest(request)).rejects.toThrow('Access denied: organization mismatch');
    });

    it('should require authentication', async () => {
      // Mock no auth data
      vi.mocked(require('~encore/auth').getAuthData).mockReturnValue(null);

      const request = createMockProcessRequest();

      // Act & Assert
      await expect(processRequest(request)).rejects.toThrow('Authentication required');
    });
  });

  describe('POST /intelligence/process/stream', () => {
    it('should stream workflow refinement updates', async () => {
      // Arrange
      const request = createMockRefinementRequest({
        message: 'Add comprehensive logging and monitoring',
        stream: true
      });

      const streamChunks = [
        createMockStreamChunk({
          delta: 'Analyzing your request...',
          content: 'Analyzing your request...',
          finished: false,
          type: 'analysis'
        }),
        createMockStreamChunk({
          delta: ' Adding logging capabilities...',
          content: 'Analyzing your request... Adding logging capabilities...',
          finished: false,
          type: 'generation'
        }),
        createMockStreamChunk({
          delta: ' Finalizing workflow...',
          content: 'Analyzing your request... Adding logging capabilities... Finalizing workflow...',
          finished: true,
          workflowRevision: mockWorkflowRevision,
          finishReason: 'completed',
          readyToDeploy: true,
          type: 'completion',
          revisionContext: {
            isRefinement: true,
            baseWorkflowId: mockCurrentWorkflowState.workflowId,
            baseVersion: 1,
            targetVersion: 2,
            changeType: 'refine',
            preservedElements: ['ValidateInput', 'ProcessData', 'SendResponse'],
            modifiedElements: ['Added logging to all states']
          }
        })
      ];

      const mockStream = {
        send: vi.fn(),
        close: vi.fn()
      };

      mockSessionService.getSession.mockResolvedValue(createMockSession({
        context: { currentWorkflow: mockCurrentWorkflowState }
      }));

      mockIntelligenceService.processStreamingRequest.mockResolvedValue({
        stream: (async function* () {
          for (const chunk of streamChunks) {
            yield chunk;
          }
        })(),
        requestId: 'test-request-123',
        sessionId: TEST_SESSION_ID,
        metadata: {
          startTime: Date.now(),
          userId: TEST_USER_ID,
          organizationId: TEST_ORGANIZATION_ID
        }
      });

      // Act
      await processStreamingRequest(request, mockStream as any);

      // Assert
      expect(mockStream.send).toHaveBeenCalledTimes(3);
      expect(mockStream.close).toHaveBeenCalledTimes(1);

      // Verify the final chunk has revision context
      const finalChunk = mockStream.send.mock.calls[2][0];
      expect(finalChunk.finished).toBe(true);
      expect(finalChunk.workflowRevision).toBeDefined();
      expect(finalChunk.revisionContext).toBeDefined();
      expect(finalChunk.revisionContext.isRefinement).toBe(true);
      expect(finalChunk.revisionContext.preservedElements).toContain('ValidateInput');
    });

    it('should preserve workflow state in streaming responses', async () => {
      // Arrange
      const request = createMockRefinementRequest({
        message: 'Add error handling',
        stream: true,
        context: {
          currentWorkflow: mockCurrentWorkflowState,
          refinementContext: {
            isIncremental: true,
            preserveExisting: true
          }
        }
      });

      const mockStream = {
        send: vi.fn(),
        close: vi.fn()
      };

      mockSessionService.getSession.mockResolvedValue(createMockSession());

      const finalChunk = createMockStreamChunk({
        finished: true,
        workflowRevision: {
          ...mockWorkflowRevision,
          specification: {
            ...mockWorkflowRevision.specification,
            states: [
              // Original states preserved
              ...mockCurrentWorkflowState.specification.states,
              // New error handling states added
              {
                name: 'HandleErrors',
                type: 'operation',
                actionMode: 'sequential',
                actions: [{ name: 'logError', functionRef: { refName: 'errorHandler' } }],
                end: true
              }
            ]
          }
        },
        revisionContext: {
          isRefinement: true,
          baseWorkflowId: mockCurrentWorkflowState.workflowId,
          baseVersion: 1,
          targetVersion: 2,
          changeType: 'refine',
          preservedElements: mockCurrentWorkflowState.specification.states.map(s => s.name),
          modifiedElements: ['Added HandleErrors state']
        }
      });

      mockIntelligenceService.processStreamingRequest.mockResolvedValue({
        stream: (async function* () {
          yield finalChunk;
        })(),
        requestId: 'test-request-123',
        sessionId: TEST_SESSION_ID,
        metadata: { startTime: Date.now(), userId: TEST_USER_ID, organizationId: TEST_ORGANIZATION_ID }
      });

      // Act
      await processStreamingRequest(request, mockStream as any);

      // Assert
      const sentChunk = mockStream.send.mock.calls[0][0];
      expect(sentChunk.revisionContext.preservedElements).toEqual(
        mockCurrentWorkflowState.specification.states.map(s => s.name)
      );
      expect(sentChunk.workflowRevision.specification.states.length).toBeGreaterThan(
        mockCurrentWorkflowState.specification.states.length
      );
    });

    it('should handle streaming errors gracefully', async () => {
      // Arrange
      const request = createMockRefinementRequest({ stream: true });
      const mockStream = {
        send: vi.fn(),
        close: vi.fn()
      };

      mockSessionService.getSession.mockResolvedValue(createMockSession());
      mockIntelligenceService.processStreamingRequest.mockRejectedValue(new Error('LLM service unavailable'));

      // Act
      await processStreamingRequest(request, mockStream as any);

      // Assert
      expect(mockStream.send).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.stringContaining('I apologize, but I encountered an issue'),
          finished: true,
          action: 'error',
          finishReason: 'error'
        })
      );
      expect(mockStream.close).toHaveBeenCalled();
    });
  });
});
