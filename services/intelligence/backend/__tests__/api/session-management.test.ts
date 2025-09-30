/**
 * Session Management API Integration Tests
 * Tests session endpoints for conversation flow and state persistence
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getSessionInfo,
  clearSession,
  updateSessionContext,
  listUserSessions,
  cleanupSessions
} from '@/routes/session.routes';
import { SessionService } from '@/services/session.service';
import type { SessionInfoResponseDto } from '@/dto';
import {
  createMockSession,
  mockCurrentWorkflowState,
  TEST_ORGANIZATION_ID,
  TEST_USER_ID,
  TEST_SESSION_ID
} from './test-utils/mock-data';

// Mock the session service
vi.mock('@/services/session.service', () => ({
  SessionService: vi.fn()
}));

describe('Session Management API Integration Tests', () => {
  let mockSessionService: any;

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup mock session service
    mockSessionService = {
      getSession: vi.fn(),
      createSession: vi.fn(),
      updateSession: vi.fn(),
      deleteSession: vi.fn(),
      getActiveSessionCount: vi.fn(),
      cleanup: vi.fn()
    };
    (SessionService as any).mockImplementation(() => mockSessionService);
  });

  describe('GET /intelligence/session/:sessionId', () => {
    it('should retrieve session with workflow state', async () => {
      // Arrange
      const mockSession = createMockSession({
        context: {
          conversation_step: 'workflow_created',
          currentWorkflow: mockCurrentWorkflowState,
          last_intent: 'create_workflow',
          confidence: 0.95
        },
        message_count: 3
      });

      mockSessionService.getSession.mockResolvedValue(mockSession);

      // Act
      const response = await getSessionInfo({ sessionId: TEST_SESSION_ID });

      // Assert
      expect(response).toBeDefined();
      expect(response.session_id).toBe(TEST_SESSION_ID);
      expect(response.context).toBeDefined();
      expect(response.context.currentWorkflow).toBeDefined();
      expect(response.context.currentWorkflow.workflowId).toBe(mockCurrentWorkflowState.workflowId);
      expect(response.message_count).toBe(3);
      expect(response.status).toBe('active');

      // Verify service call
      expect(mockSessionService.getSession).toHaveBeenCalledWith(TEST_SESSION_ID);
    });

    it('should handle session not found', async () => {
      // Arrange
      mockSessionService.getSession.mockResolvedValue(null);

      // Act & Assert
      await expect(getSessionInfo({ sessionId: 'non-existent' })).rejects.toThrow('Session not found');
    });

    it('should validate session ownership', async () => {
      // Arrange
      const otherUserSession = createMockSession({
        user_id: 'other-user-456',
        organization_id: 'other-organization-456'
      });

      mockSessionService.getSession.mockResolvedValue(otherUserSession);

      // Act & Assert
      await expect(getSessionInfo({ sessionId: TEST_SESSION_ID })).rejects.toThrow('Access denied to requested session');
    });
  });

  describe('DELETE /intelligence/session/:sessionId', () => {
    it('should clear session successfully', async () => {
      // Arrange
      const mockSession = createMockSession();
      mockSessionService.getSession.mockResolvedValue(mockSession);
      mockSessionService.deleteSession.mockResolvedValue(true);

      // Act
      const response = await clearSession({ sessionId: TEST_SESSION_ID });

      // Assert
      expect(response.success).toBe(true);
      expect(response.message).toBe('Session cleared successfully');

      // Verify service calls
      expect(mockSessionService.getSession).toHaveBeenCalledWith(TEST_SESSION_ID);
      expect(mockSessionService.deleteSession).toHaveBeenCalledWith(TEST_SESSION_ID);
    });

    it('should handle clearing non-existent session gracefully', async () => {
      // Arrange
      mockSessionService.getSession.mockResolvedValue(null);

      // Act
      const response = await clearSession({ sessionId: 'non-existent' });

      // Assert
      expect(response.success).toBe(true);
      expect(response.message).toBe('Session cleared successfully');

      // Should not call deleteSession for non-existent sessions
      expect(mockSessionService.deleteSession).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /intelligence/session/:sessionId', () => {
    it('should update session context successfully', async () => {
      // Arrange
      const existingSession = createMockSession({
        context: {
          conversation_step: 'initial',
          last_intent: 'create_workflow'
        }
      });

      const contextUpdate = {
        conversation_step: 'refinement',
        currentWorkflow: mockCurrentWorkflowState,
        refinement_count: 1
      };

      const updatedSession = createMockSession({
        context: {
          ...existingSession.context,
          ...contextUpdate
        }
      });

      mockSessionService.getSession.mockResolvedValue(existingSession);
      mockSessionService.updateSession.mockResolvedValue(updatedSession);

      // Act
      const response = await updateSessionContext({
        sessionId: TEST_SESSION_ID,
        context: contextUpdate
      });

      // Assert
      expect(response).toBeDefined();
      expect(response.context.conversation_step).toBe('refinement');
      expect(response.context.currentWorkflow).toBeDefined();
      expect(response.context.refinement_count).toBe(1);

      // Verify service calls
      expect(mockSessionService.updateSession).toHaveBeenCalledWith(
        TEST_SESSION_ID,
        {
          context: {
            ...existingSession.context,
            ...contextUpdate
          }
        }
      );
    });

    it('should preserve existing context when updating', async () => {
      // Arrange
      const existingSession = createMockSession({
        context: {
          conversation_step: 'workflow_created',
          currentWorkflow: mockCurrentWorkflowState,
          user_preferences: { theme: 'dark', language: 'en' },
          session_metadata: { source: 'web_ui', version: '1.0' }
        }
      });

      const partialUpdate = {
        conversation_step: 'refinement',
        last_message: 'Add error handling'
      };

      const updatedSession = createMockSession({
        context: {
          ...existingSession.context,
          ...partialUpdate
        }
      });

      mockSessionService.getSession.mockResolvedValue(existingSession);
      mockSessionService.updateSession.mockResolvedValue(updatedSession);

      // Act
      const response = await updateSessionContext({
        sessionId: TEST_SESSION_ID,
        context: partialUpdate
      });

      // Assert
      expect(response.context.conversation_step).toBe('refinement');
      expect(response.context.last_message).toBe('Add error handling');

      // Verify existing context is preserved
      expect(response.context.currentWorkflow).toBeDefined();
      expect(response.context.user_preferences).toBeDefined();
      expect(response.context.session_metadata).toBeDefined();
    });

    it('should handle update of non-existent session', async () => {
      // Arrange
      mockSessionService.getSession.mockResolvedValue(null);

      // Act & Assert
      await expect(updateSessionContext({
        sessionId: 'non-existent',
        context: { test: 'value' }
      })).rejects.toThrow('Session not found');
    });
  });

  describe('GET /intelligence/sessions', () => {
    it('should list user sessions with filtering', async () => {
      // Arrange
      const mockSessions = [
        createMockSession({
          session_id: 'session-1',
          status: 'active',
          context: { conversation_step: 'workflow_created' },
          message_count: 5
        }),
        createMockSession({
          session_id: 'session-2',
          status: 'idle',
          context: { conversation_step: 'refinement' },
          message_count: 3
        }),
        createMockSession({
          session_id: 'session-3',
          status: 'active',
          context: { conversation_step: 'initial' },
          message_count: 1
        })
      ];

      mockSessionService.getActiveSessionCount.mockResolvedValue(2);

      // Mock the actual implementation behavior
      const mockResponse = {
        sessions: mockSessions.filter(s => s.status === 'active').slice(0, 50),
        total_count: 2,
        active_count: 2
      };

      // Act
      const response = await listUserSessions({ status: 'active', limit: 50 });

      // Assert - Note: This uses the mock implementation from the route
      expect(response).toBeDefined();
      expect(response.sessions).toBeDefined();
      expect(response.total_count).toBeDefined();
      expect(response.active_count).toBeDefined();
      expect(typeof response.active_count).toBe('number');

      // Verify service call
      expect(mockSessionService.getActiveSessionCount).toHaveBeenCalled();
    });

    it('should apply limit correctly', async () => {
      // Arrange
      mockSessionService.getActiveSessionCount.mockResolvedValue(10);

      // Act
      const response = await listUserSessions({ limit: 2 });

      // Assert - Uses mock data from route implementation
      expect(response.sessions.length).toBeLessThanOrEqual(2);
    });

    it('should filter by status', async () => {
      // Arrange
      mockSessionService.getActiveSessionCount.mockResolvedValue(5);

      // Act
      const response = await listUserSessions({ status: 'active' });

      // Assert - Mock implementation returns filtered results
      expect(response.sessions.every(s => s.status === 'active')).toBe(true);
    });
  });

  describe('POST /intelligence/sessions/cleanup', () => {
    it('should cleanup expired sessions', async () => {
      // Arrange
      mockSessionService.cleanup.mockResolvedValue(5); // 5 sessions cleaned
      mockSessionService.getActiveSessionCount.mockResolvedValue(10); // 10 remaining

      // Act
      const response = await cleanupSessions();

      // Assert
      expect(response.cleaned_count).toBe(5);
      expect(response.remaining_count).toBe(10);
      expect(response.cleanup_time).toBeDefined();
      expect(new Date(response.cleanup_time)).toBeInstanceOf(Date);

      // Verify service calls
      expect(mockSessionService.cleanup).toHaveBeenCalled();
      expect(mockSessionService.getActiveSessionCount).toHaveBeenCalled();
    });

    it('should handle cleanup with no expired sessions', async () => {
      // Arrange
      mockSessionService.cleanup.mockResolvedValue(0); // No sessions cleaned
      mockSessionService.getActiveSessionCount.mockResolvedValue(15); // All active

      // Act
      const response = await cleanupSessions();

      // Assert
      expect(response.cleaned_count).toBe(0);
      expect(response.remaining_count).toBe(15);
    });
  });

  describe('Session Workflow State Persistence', () => {
    it('should maintain workflow state across conversation turns', async () => {
      // Arrange
      let sessionState = createMockSession({
        context: {
          conversation_step: 'initial'
        },
        message_count: 0
      });

      // Simulate conversation flow
      const conversationFlow = [
        {
          step: 'workflow_created',
          context: {
            currentWorkflow: mockCurrentWorkflowState,
            last_intent: 'create_workflow'
          },
          message_count: 1
        },
        {
          step: 'refinement',
          context: {
            currentWorkflow: {
              ...mockCurrentWorkflowState,
              versionInfo: { ...mockCurrentWorkflowState.versionInfo, currentVersion: 2 }
            },
            last_intent: 'refine_workflow',
            refinement_history: ['Added error handling']
          },
          message_count: 2
        },
        {
          step: 'validation',
          context: {
            currentWorkflow: {
              ...mockCurrentWorkflowState,
              versionInfo: { ...mockCurrentWorkflowState.versionInfo, currentVersion: 3 }
            },
            last_intent: 'validate_workflow',
            validation_results: { is_valid: true, warnings: [] }
          },
          message_count: 3
        }
      ];

      for (const turn of conversationFlow) {
        // Update session state
        sessionState = createMockSession({
          context: {
            ...sessionState.context,
            conversation_step: turn.step,
            ...turn.context
          },
          message_count: turn.message_count
        });

        mockSessionService.getSession.mockResolvedValue(sessionState);

        // Act
        const response = await getSessionInfo({ sessionId: TEST_SESSION_ID });

        // Assert
        expect(response.context.conversation_step).toBe(turn.step);
        expect(response.message_count).toBe(turn.message_count);

        if (turn.context.currentWorkflow) {
          expect(response.context.currentWorkflow).toBeDefined();
          expect(response.context.currentWorkflow.versionInfo.currentVersion).toBe(
            turn.context.currentWorkflow.versionInfo.currentVersion
          );
        }
      }
    });

    it('should preserve workflow drafts during session updates', async () => {
      // Arrange
      const initialSession = createMockSession({
        context: {
          conversation_step: 'workflow_created',
          currentWorkflow: mockCurrentWorkflowState,
          workflow_drafts: [
            {
              version: 1,
              specification: mockCurrentWorkflowState.specification,
              created_at: new Date().toISOString()
            }
          ]
        }
      });

      const refinedWorkflow = {
        ...mockCurrentWorkflowState,
        versionInfo: { ...mockCurrentWorkflowState.versionInfo, currentVersion: 2 }
      };

      const updatedSession = createMockSession({
        context: {
          ...initialSession.context,
          conversation_step: 'refinement',
          currentWorkflow: refinedWorkflow,
          workflow_drafts: [
            ...initialSession.context.workflow_drafts,
            {
              version: 2,
              specification: refinedWorkflow.specification,
              created_at: new Date().toISOString(),
              changes: ['Added error handling', 'Improved state transitions']
            }
          ]
        }
      });

      mockSessionService.getSession.mockResolvedValue(initialSession);
      mockSessionService.updateSession.mockResolvedValue(updatedSession);

      // Act
      const response = await updateSessionContext({
        sessionId: TEST_SESSION_ID,
        context: {
          conversation_step: 'refinement',
          currentWorkflow: refinedWorkflow
        }
      });

      // Assert
      expect(response.context.workflow_drafts).toBeDefined();
      expect(response.context.workflow_drafts.length).toBe(2);
      expect(response.context.workflow_drafts[0].version).toBe(1);
      expect(response.context.workflow_drafts[1].version).toBe(2);
      expect(response.context.currentWorkflow.versionInfo.currentVersion).toBe(2);
    });
  });
});
