/**
 * Streaming Intelligence API Tests
 * Tests the streaming endpoint functionality
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ProcessRequestDto, ProcessStreamChunkDto } from '../dto';
import { getIntelligenceService } from '../services/intelligence.service';

describe('Intelligence Streaming API', () => {
  const intelligenceService = getIntelligenceService();

  const testRequest: ProcessRequestDto = {
    session_id: 'test_session_123',
    tenant_id: 'test_tenant_456',
    user_id: 'test_user_789',
    message: 'Create a workflow for data processing',
    conversation_step: 'requirements_gathering',
    context: { workflow_type: 'data_processing' },
    stream: true,
  };

  beforeEach(() => {
    // Setup test environment
  });

  afterEach(() => {
    // Cleanup test environment
  });

  it('should process streaming request and return stream response', async () => {
    const response = await intelligenceService.processStreamingRequest(testRequest);
    
    expect(response).toBeDefined();
    expect(response.sessionId).toBe(testRequest.session_id);
    expect(response.requestId).toBeDefined();
    expect(response.metadata).toBeDefined();
    expect(response.metadata.userId).toBe(testRequest.user_id);
    expect(response.metadata.tenantId).toBe(testRequest.tenant_id);
    expect(response.stream).toBeDefined();
  });

  it('should stream chunks with proper structure', async () => {
    const response = await intelligenceService.processStreamingRequest(testRequest);
    const chunks: ProcessStreamChunkDto[] = [];
    
    // Collect all chunks
    for await (const chunk of response.stream) {
      chunks.push(chunk);
      
      // Verify chunk structure
      expect(chunk).toBeDefined();
      expect(typeof chunk.delta).toBe('string');
      expect(typeof chunk.content).toBe('string');
      expect(typeof chunk.finished).toBe('boolean');
      expect(typeof chunk.processingTime).toBe('number');
      
      if (chunk.finished) {
        expect(chunk.action).toBeDefined();
        expect(chunk.conversation_context).toBeDefined();
        expect(chunk.conversation_context?.step).toBeDefined();
        expect(chunk.conversation_context?.confidence).toBeGreaterThanOrEqual(0);
        expect(chunk.conversation_context?.confidence).toBeLessThanOrEqual(1);
        expect(typeof chunk.ready_to_deploy).toBe('boolean');
        break;
      }
    }
    
    // Should have at least one chunk
    expect(chunks.length).toBeGreaterThan(0);
    
    // Last chunk should be marked as finished
    const lastChunk = chunks[chunks.length - 1];
    expect(lastChunk.finished).toBe(true);
    
    // Final content should be accumulated from all deltas
    const accumulatedContent = chunks.reduce((acc, chunk, index) => {
      if (index === 0) return chunk.delta;
      return acc + ' ' + chunk.delta;
    }, '');
    
    expect(lastChunk.content).toContain(accumulatedContent.trim());
  });

  it('should handle streaming request errors gracefully', async () => {
    const invalidRequest: ProcessRequestDto = {
      ...testRequest,
      session_id: '', // Invalid session ID
    };

    const response = await intelligenceService.processStreamingRequest(invalidRequest);
    const chunks: ProcessStreamChunkDto[] = [];
    
    for await (const chunk of response.stream) {
      chunks.push(chunk);
      if (chunk.finished) break;
    }
    
    expect(chunks.length).toBeGreaterThan(0);
    const errorChunk = chunks[chunks.length - 1];
    expect(errorChunk.finished).toBe(true);
    expect(errorChunk.action).toBe('error');
    expect(errorChunk.finishReason).toBe('error');
  });

  it('should include workflow specs for workflow creation states', async () => {
    const workflowRequest: ProcessRequestDto = {
      ...testRequest,
      conversation_step: 'creating_workflow',
      message: 'Yes, create the workflow specification',
    };

    const response = await intelligenceService.processStreamingRequest(workflowRequest);
    
    for await (const chunk of response.stream) {
      if (chunk.finished) {
        // Should include workflow spec for workflow creation
        if (chunk.action === 'create_workflow') {
          expect(chunk.workflow_spec).toBeDefined();
        }
        break;
      }
    }
  });

  it('should include recommendations for recommendation states', async () => {
    const recommendationRequest: ProcessRequestDto = {
      ...testRequest,
      conversation_step: 'generating_recommendations',
      message: 'What do you recommend for my workflow?',
    };

    const response = await intelligenceService.processStreamingRequest(recommendationRequest);
    
    for await (const chunk of response.stream) {
      if (chunk.finished) {
        // Should include recommendations
        if (chunk.action === 'provide_recommendations') {
          expect(chunk.recommendations).toBeDefined();
          expect(Array.isArray(chunk.recommendations)).toBe(true);
        }
        break;
      }
    }
  });

  it('should maintain conversation context across streaming chunks', async () => {
    const response = await intelligenceService.processStreamingRequest(testRequest);
    let conversationContext;
    
    for await (const chunk of response.stream) {
      if (chunk.conversation_context) {
        conversationContext = chunk.conversation_context;
      }
      
      if (chunk.finished) {
        expect(conversationContext).toBeDefined();
        expect(conversationContext?.step).toBeDefined();
        expect(conversationContext?.confidence).toBeGreaterThan(0);
        break;
      }
    }
  });

  it('should track processing time correctly', async () => {
    const response = await intelligenceService.processStreamingRequest(testRequest);
    let lastProcessingTime = 0;
    
    for await (const chunk of response.stream) {
      expect(chunk.processingTime).toBeGreaterThanOrEqual(lastProcessingTime);
      lastProcessingTime = chunk.processingTime;
      
      if (chunk.finished) {
        expect(chunk.processingTime).toBeGreaterThan(0);
        break;
      }
    }
  });
});