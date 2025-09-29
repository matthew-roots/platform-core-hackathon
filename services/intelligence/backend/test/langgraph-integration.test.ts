/**
 * LangGraph Integration Tests
 * Tests the improved LangGraph implementation for contextual responses
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getLangGraphStateManager } from '../core/langgraph-state-manager';
import type { ProcessRequestDto } from '../dto';

describe('LangGraph Integration Tests', () => {
  let stateManager: ReturnType<typeof getLangGraphStateManager>;

  beforeEach(() => {
    stateManager = getLangGraphStateManager();
    vi.clearAllMocks();
  });

  describe('State Management', () => {
    it('should return streaming-enabled state for new sessions', () => {
      const sessionId = 'test-session-1';
      const state = stateManager.getState(sessionId);

      expect(state.value).toBe('ready_for_request');
      expect(state.can('process')).toBe(true);
    });

    it('should return true for streaming states in isInState check', () => {
      const sessionId = 'test-session-2';

      expect(stateManager.isInState(sessionId, 'ready_for_request')).toBe(true);
      expect(stateManager.isInState(sessionId, 'analyzing_intent')).toBe(true);
      expect(stateManager.isInState(sessionId, 'generating_response')).toBe(true);
      expect(stateManager.isInState(sessionId, ['ready_for_request', 'analyzing_intent'])).toBe(true);
    });
  });

  describe('Request Processing', () => {
    it('should process workflow-related requests with high confidence', async () => {
      const request: ProcessRequestDto = {
        session_id: 'test-workflow-session',
        organization_id: 'organization-123',
        user_id: 'user-456',
        message: 'I need to create a workflow that processes customer data automatically',
        conversation_step: 'initial',
        context: {}
      };

      const result = await stateManager.processRequest(
        request.session_id,
        request.user_id,
        request.organization_id,
        request
      );

      expect(result.message).toBeDefined();
      expect(result.message).not.toBe('I can help you create a new workflow!'); // Should not be template
      expect(result.conversation_context.intent).toBe('create_workflow');
      expect(result.conversation_context.confidence).toBeGreaterThan(0.6);
      expect(result.action).toBe('create_workflow');
    }, 30000);

    it('should handle streaming requests properly', async () => {
      const request: ProcessRequestDto = {
        session_id: 'test-streaming-session',
        organization_id: 'organization-123',
        user_id: 'user-456',
        message: 'Help me automate my email processing workflow',
        conversation_step: 'initial',
        context: {},
        stream: true
      };

      const streamResponse = await stateManager.processStreamingRequest(
        request.session_id,
        request.user_id,
        request.organization_id,
        request
      );

      expect(streamResponse.stream).toBeDefined();
      expect(streamResponse.sessionId).toBe(request.session_id);
      expect(streamResponse.requestId).toBeDefined();

      // Test streaming chunks
      const chunks: any[] = [];
      for await (const chunk of streamResponse.stream) {
        chunks.push(chunk);
        if (chunk.finished) {
          break;
        }
      }

      expect(chunks.length).toBeGreaterThan(0);
      const finalChunk = chunks[chunks.length - 1];
      expect(finalChunk.finished).toBe(true);
      expect(finalChunk.content).toBeDefined();
      expect(finalChunk.content).not.toBe('I can help you create a new workflow!'); // Should not be template
      expect(finalChunk.conversationContext).toBeDefined();
    }, 30000);
  });

  describe('Intent Analysis', () => {
    it('should correctly identify workflow-related intents', async () => {
      const workflowMessages = [
        'I want to automate my daily reports',
        'Can you help me create a workflow for processing invoices?',
        'I need to schedule a process that runs every morning',
        'Help me build an automation for customer onboarding'
      ];

      for (const message of workflowMessages) {
        const request: ProcessRequestDto = {
          session_id: `intent-test-${Date.now()}`,
          organization_id: 'organization-123',
          user_id: 'user-456',
          message,
          conversation_step: 'initial',
          context: {}
        };

        const result = await stateManager.processRequest(
          request.session_id,
          request.user_id,
          request.organization_id,
          request
        );

        expect(result.conversation_context.intent).toBe('create_workflow');
        expect(result.conversation_context.confidence).toBeGreaterThan(0.6);
        expect(result.message).toContain('workflow' || 'automation' || 'process');
      }
    }, 60000);
  });

  describe('Error Handling', () => {
    it('should handle malformed requests gracefully', async () => {
      const request: ProcessRequestDto = {
        session_id: 'error-test-session',
        organization_id: 'organization-123',
        user_id: 'user-456',
        message: '', // Empty message
        conversation_step: 'initial',
        context: {}
      };

      const result = await stateManager.processRequest(
        request.session_id,
        request.user_id,
        request.organization_id,
        request
      );

      expect(result.message).toBeDefined();
      expect(result.conversation_context.step).toBeDefined();
    });
  });
});
