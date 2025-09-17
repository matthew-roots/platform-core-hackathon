/**
 * Hybrid Integration Tests
 * 
 * Verifies that the knowledge graph integration works correctly
 * with the existing SSE and multi-level streaming infrastructure
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { getEnhancedIntelligenceService } from "../core/hybrid";
import { streamingIntegration } from "../core/hybrid/streaming-integration";
import type { ProcessRequestDto, ProcessStreamChunkDto } from "../dto";

// Mock the knowledge graph client
vi.mock("~encore/clients", () => ({
  knowledgeGraph: {
    listGraphs: vi.fn().mockResolvedValue({ data: [] }),
    createGraph: vi.fn().mockResolvedValue({
      data: {
        id: "test-graph-id",
        sessionId: "test-session",
        graph: { nodes: {}, edges: [] },
        metadata: { version: 1 }
      }
    }),
    searchEntities: vi.fn().mockResolvedValue({ data: [] }),
    detectPatterns: vi.fn().mockResolvedValue({ data: [] }),
    semanticSearch: vi.fn().mockResolvedValue({ 
      data: { relationships: [], embeddings: undefined } 
    }),
    createEntity: vi.fn().mockResolvedValue({ data: { id: "entity-id" } }),
    createRelationship: vi.fn().mockResolvedValue({ data: { id: "rel-id" } })
  }
}));

describe("Hybrid Integration with Streaming", () => {
  let enhancedService: ReturnType<typeof getEnhancedIntelligenceService>;
  
  beforeEach(() => {
    enhancedService = getEnhancedIntelligenceService({
      enableKnowledgeGraph: true,
      enablePatternLearning: true,
      enableTopicTracking: true,
      maxEnrichmentLatency: 50
    });
  });
  
  afterEach(() => {
    vi.clearAllMocks();
  });
  
  describe("Enhanced Intelligence Service", () => {
    it("should process request with knowledge graph enrichment", async () => {
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Create a workflow for claim processing",
        conversation_step: "initial",
        context: {}
      };
      
      const response = await enhancedService.processRequest(request);
      
      expect(response).toBeDefined();
      expect(response.conversation_context).toBeDefined();
      // The service should still work even if enrichment fails
      expect(response.action).toBeDefined();
    });
    
    it("should stream with context injection", async () => {
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Help me understand this workflow",
        conversation_step: "clarification",
        context: {}
      };
      
      const chunks: ProcessStreamChunkDto[] = [];
      const stream = enhancedService.streamRequest(request);
      
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      
      // Should have at least one chunk
      expect(chunks.length).toBeGreaterThan(0);
      
      // Check if context chunk was injected
      const contextChunk = chunks.find(c => c.type === "context");
      if (contextChunk) {
        expect(contextChunk.metadata?.contextReady).toBe(true);
      }
    });
  });
  
  describe("Streaming Integration", () => {
    it("should enhance stream without disrupting flow", async () => {
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Generate a report",
        conversation_step: "execution",
        context: {}
      };
      
      // Create a mock original stream
      async function* mockStream(): AsyncGenerator<ProcessStreamChunkDto> {
        yield { type: "start", content: null, metadata: {}, done: false };
        yield { type: "token", content: "Hello", metadata: {}, done: false };
        yield { type: "token", content: " world", metadata: {}, done: false };
        yield { type: "end", content: null, metadata: {}, done: true };
      }
      
      const enhancedStream = streamingIntegration.enhanceStream(
        mockStream(),
        request
      );
      
      const chunks: ProcessStreamChunkDto[] = [];
      for await (const chunk of enhancedStream) {
        chunks.push(chunk);
      }
      
      // Should preserve all original chunks
      expect(chunks.length).toBeGreaterThanOrEqual(4);
      
      // Check tokens are preserved
      const tokens = chunks.filter(c => c.type === "token");
      expect(tokens.length).toBe(2);
      expect(tokens[0].content).toBe("Hello");
      expect(tokens[1].content).toBe(" world");
    });
    
    it("should handle enrichment timeout gracefully", async () => {
      const integration = new streamingIntegration.constructor(
        undefined,
        { enrichmentTimeout: 1 } // 1ms timeout to force timeout
      );
      
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Test timeout handling",
        conversation_step: "test",
        context: {}
      };
      
      async function* mockStream(): AsyncGenerator<ProcessStreamChunkDto> {
        yield { type: "token", content: "Response", metadata: {}, done: false };
      }
      
      const enhancedStream = integration.enhanceStream(mockStream(), request);
      
      const chunks: ProcessStreamChunkDto[] = [];
      for await (const chunk of enhancedStream) {
        chunks.push(chunk);
      }
      
      // Should still stream even if enrichment times out
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks.find(c => c.content === "Response")).toBeDefined();
    });
  });
  
  describe("Backward Compatibility", () => {
    it("should work with knowledge graph disabled", async () => {
      const service = getEnhancedIntelligenceService({
        enableKnowledgeGraph: false
      });
      
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Process without knowledge graph",
        conversation_step: "test",
        context: {}
      };
      
      const response = await service.processRequest(request);
      
      expect(response).toBeDefined();
      expect(response.action).toBeDefined();
      // Should work normally without enrichment
    });
    
    it("should preserve SSE streaming format", async () => {
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Test SSE compatibility",
        conversation_step: "test",
        context: {}
      };
      
      const stream = enhancedService.streamRequest(request);
      
      for await (const chunk of stream) {
        // Verify chunk format matches expected SSE structure
        expect(chunk).toHaveProperty("type");
        expect(chunk).toHaveProperty("metadata");
        expect(chunk).toHaveProperty("done");
        
        // Metadata should be preserved
        if (chunk.metadata) {
          expect(typeof chunk.metadata).toBe("object");
        }
      }
    });
  });
  
  describe("Error Handling", () => {
    it("should continue streaming if knowledge graph fails", async () => {
      // Mock knowledge graph failure
      const { knowledgeGraph } = await import("~encore/clients");
      vi.mocked(knowledgeGraph.listGraphs).mockRejectedValueOnce(
        new Error("Knowledge graph unavailable")
      );
      
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Continue despite failure",
        conversation_step: "test",
        context: {}
      };
      
      const stream = enhancedService.streamRequest(request);
      const chunks: ProcessStreamChunkDto[] = [];
      
      // Should not throw, should continue streaming
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      
      expect(chunks.length).toBeGreaterThan(0);
    });
    
    it("should handle persistence failures gracefully", async () => {
      const { knowledgeGraph } = await import("~encore/clients");
      vi.mocked(knowledgeGraph.createEntity).mockRejectedValueOnce(
        new Error("Failed to persist")
      );
      
      const request: ProcessRequestDto = {
        session_id: "test-session",
        tenant_id: "test-tenant",
        user_id: "test-user",
        message: "Test persistence failure",
        conversation_step: "test",
        context: {}
      };
      
      // Should complete without throwing
      const response = await enhancedService.processRequest(request);
      expect(response).toBeDefined();
    });
  });
});