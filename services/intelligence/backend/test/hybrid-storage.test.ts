/**
 * Integration tests for hybrid storage system
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { hybridCheckpointer } from "../core/hybrid-checkpointer";
import { workflowRevisionManager } from "../core/workflow-revision-manager";
import { incrementalStateTracker } from "../core/incremental-state-tracker";
import { synchronizedStateManager } from "../core/synchronized-state-manager";
import type { RunnableConfig } from "@langchain/core/runnables";
import { ConversationState } from "../core/conversation-graph";
import { HumanMessage, AIMessage } from "@langchain/core/messages";

describe("Hybrid Storage System", () => {
  const testSessionId = "test-session-123";
  const testUserId = "test-user-456";
  const testTenantId = "test-tenant-789";
  
  const testConfig: RunnableConfig = {
    configurable: {
      thread_id: testSessionId,
      user_id: testUserId,
      tenant_id: testTenantId,
    },
  };
  
  const createTestState = (): ConversationState => ({
    sessionId: testSessionId,
    userId: testUserId,
    tenantId: testTenantId,
    messages: [
      new HumanMessage("Create a workflow for processing invoices"),
    ],
    currentStep: "analyzing_intent",
    confidence: 0.85,
    entities: {
      task: "invoice processing",
      domain: "finance",
    },
    requirements: {},
    progress: {
      completionPercentage: 25,
      currentPhase: "understanding",
      remainingTasks: 3,
    },
    metadata: {},
    errorCount: 0,
    retryCount: 0,
    readyToDeploy: false,
  });
  
  beforeEach(async () => {
    // Clear any existing data
    await hybridCheckpointer.clearThread(testSessionId);
    workflowRevisionManager.clearSession(testSessionId);
    incrementalStateTracker.clearSession(testSessionId);
  });
  
  afterEach(async () => {
    // Cleanup after each test
    await hybridCheckpointer.clearThread(testSessionId);
    workflowRevisionManager.clearSession(testSessionId);
    incrementalStateTracker.clearSession(testSessionId);
  });
  
  describe("Hybrid Checkpointer", () => {
    it("should save and retrieve checkpoints", async () => {
      const state = createTestState();
      const checkpoint = {
        id: "checkpoint-1",
        channel_values: state,
        channel_versions: {},
        versions_seen: {},
      };
      
      // Save checkpoint
      await hybridCheckpointer.put(testConfig, checkpoint, {
        source: "test",
        thread_id: testSessionId,
      });
      
      // Retrieve checkpoint
      const retrieved = await hybridCheckpointer.getTuple(testConfig);
      
      expect(retrieved).toBeDefined();
      expect(retrieved![0].channel_values).toEqual(state);
    });
    
    it("should handle Redis fallback gracefully", async () => {
      const state = createTestState();
      const checkpoint = {
        id: "checkpoint-2",
        channel_values: state,
        channel_versions: {},
        versions_seen: {},
      };
      
      // Save even if Redis is down (will use PostgreSQL)
      await hybridCheckpointer.put(testConfig, checkpoint, {
        source: "test",
        thread_id: testSessionId,
      });
      
      // Should still retrieve from PostgreSQL
      const retrieved = await hybridCheckpointer.getTuple(testConfig);
      expect(retrieved).toBeDefined();
    });
    
    it("should force save to PostgreSQL", async () => {
      const state = createTestState();
      const checkpoint = {
        id: "checkpoint-3",
        channel_values: state,
        channel_versions: {},
        versions_seen: {},
      };
      
      // Save to Redis
      await hybridCheckpointer.put(testConfig, checkpoint, {
        source: "test",
        thread_id: testSessionId,
      });
      
      // Force save to PostgreSQL
      await hybridCheckpointer.forceSave(testSessionId);
      
      // Clear Redis to verify PostgreSQL has the data
      await hybridCheckpointer.clearThread(testSessionId);
      
      // Should still retrieve from PostgreSQL
      const retrieved = await hybridCheckpointer.getTuple(testConfig);
      expect(retrieved).toBeDefined();
    });
  });
  
  describe("Workflow Revision Manager", () => {
    it("should track workflow revisions correctly", () => {
      const spec1 = {
        id: "workflow-1",
        name: "Invoice Processing",
        states: [
          { name: "Start", type: "operation" },
          { name: "Validate", type: "operation" },
        ],
      };
      
      const spec2 = {
        id: "workflow-1",
        name: "Invoice Processing",
        states: [
          { name: "Start", type: "operation" },
          { name: "Validate", type: "operation" },
          { name: "Process", type: "operation" },
        ],
      };
      
      // Create initial revision
      const rev1 = workflowRevisionManager.createRevision(
        testSessionId,
        spec1,
        "Create invoice workflow",
        { source: "initial" }
      );
      
      expect(rev1.version).toBe(1);
      expect(rev1.changes).toContain("Created new workflow: Invoice Processing");
      
      // Create refinement
      const rev2 = workflowRevisionManager.createRevision(
        testSessionId,
        spec2,
        "Add processing step",
        { source: "refinement" }
      );
      
      expect(rev2.version).toBe(2);
      expect(rev2.parentVersion).toBe(1);
      expect(rev2.changes).toContain("Added state: Process (operation)");
      
      // Get all revisions
      const revisions = workflowRevisionManager.getRevisions(testSessionId);
      expect(revisions).toHaveLength(2);
      
      // Get latest revision
      const latest = workflowRevisionManager.getLatestRevision(testSessionId);
      expect(latest?.version).toBe(2);
    });
    
    it("should calculate diff between revisions", () => {
      const spec1 = {
        states: [{ name: "A" }, { name: "B" }],
      };
      
      const spec2 = {
        states: [{ name: "A" }, { name: "C" }],
      };
      
      workflowRevisionManager.createRevision(
        testSessionId,
        spec1,
        "Initial",
        { source: "initial" }
      );
      
      workflowRevisionManager.createRevision(
        testSessionId,
        spec2,
        "Update",
        { source: "refinement" }
      );
      
      const diff = workflowRevisionManager.getDiff(testSessionId, 1, 2);
      
      expect(diff).toBeDefined();
      expect(diff!.added).toContain("State: C");
      expect(diff!.removed).toContain("State: B");
    });
  });
  
  describe("Incremental State Tracker", () => {
    it("should track changes incrementally", async () => {
      const state = createTestState();
      
      // Track multiple changes
      await incrementalStateTracker.trackMessage(
        testSessionId,
        new HumanMessage("Test message"),
        state,
        testConfig
      );
      
      await incrementalStateTracker.trackStepTransition(
        testSessionId,
        "analyzing_intent",
        "generating_workflow",
        state,
        testConfig
      );
      
      // Check stats
      const stats = incrementalStateTracker.getStats(testSessionId);
      expect(stats.pendingChanges).toBeGreaterThan(0);
      
      // Force save
      await incrementalStateTracker.forceSaveAll();
      
      // Verify changes were saved
      const statsAfter = incrementalStateTracker.getStats(testSessionId);
      expect(statsAfter.pendingChanges).toBe(0);
    });
    
    it("should handle workflow updates with immediate save", async () => {
      const state = createTestState();
      const workflowSpec = {
        id: "workflow-1",
        name: "Test Workflow",
        states: [],
      };
      
      // Track workflow (should save immediately)
      await incrementalStateTracker.trackWorkflow(
        testSessionId,
        workflowSpec,
        "Create test workflow",
        state,
        testConfig
      );
      
      // Stats should show no pending changes (saved immediately)
      const stats = incrementalStateTracker.getStats(testSessionId);
      expect(stats.pendingChanges).toBe(0);
      expect(stats.totalSaves).toBeGreaterThan(0);
    });
  });
  
  describe("Synchronized State Manager", () => {
    it("should initialize and manage state", async () => {
      // Initialize new state
      const state = await synchronizedStateManager.initializeState(
        testSessionId,
        testUserId,
        testTenantId,
        testConfig
      );
      
      expect(state.sessionId).toBe(testSessionId);
      expect(state.userId).toBe(testUserId);
      expect(state.tenantId).toBe(testTenantId);
      
      // Get state from cache
      const cached = synchronizedStateManager.getState(testSessionId);
      expect(cached).toEqual(state);
    });
    
    it("should queue and batch updates", async () => {
      const state = await synchronizedStateManager.initializeState(
        testSessionId,
        testUserId,
        testTenantId,
        testConfig
      );
      
      // Queue multiple updates
      await synchronizedStateManager.queueUpdate(
        testSessionId,
        {
          type: "message",
          data: new AIMessage("Response 1"),
          timestamp: new Date().toISOString(),
          source: "test",
        },
        { batchUpdates: true, saveInterval: 1000 }
      );
      
      await synchronizedStateManager.queueUpdate(
        testSessionId,
        {
          type: "metadata",
          data: { processed: true },
          timestamp: new Date().toISOString(),
          source: "test",
        },
        { batchUpdates: true, saveInterval: 1000 }
      );
      
      // Get stats
      const stats = synchronizedStateManager.getStats();
      expect(stats.pendingUpdates).toBeGreaterThan(0);
      
      // Force save
      await synchronizedStateManager.forceSave(testSessionId);
      
      // Verify saved
      const statsAfter = synchronizedStateManager.getStats();
      expect(statsAfter.pendingUpdates).toBe(0);
    });
    
    it("should add workflow revision properly", async () => {
      const state = await synchronizedStateManager.initializeState(
        testSessionId,
        testUserId,
        testTenantId,
        testConfig
      );
      
      const workflowSpec = {
        id: "workflow-1",
        name: "Test Workflow",
        states: [{ name: "Start", type: "operation" }],
      };
      
      // Add workflow revision
      await synchronizedStateManager.addWorkflowRevision(
        testSessionId,
        workflowSpec,
        "Create workflow",
        { source: "initial" }
      );
      
      // Get updated state
      const updatedState = synchronizedStateManager.getState(testSessionId);
      expect(updatedState?.workflowSpec).toEqual(workflowSpec);
      expect(updatedState?.workflowDrafts).toHaveLength(1);
      expect(updatedState?.currentWorkflowVersion).toBe(1);
    });
  });
  
  describe("End-to-End Integration", () => {
    it("should handle complete workflow refinement flow", async () => {
      // Initialize state
      const initialState = await synchronizedStateManager.initializeState(
        testSessionId,
        testUserId,
        testTenantId,
        testConfig
      );
      
      // Add initial workflow
      const workflow1 = {
        id: "invoice-workflow",
        name: "Invoice Processing",
        states: [
          { name: "Start", type: "operation" },
          { name: "End", type: "end" },
        ],
      };
      
      await synchronizedStateManager.addWorkflowRevision(
        testSessionId,
        workflow1,
        "Create invoice workflow",
        { source: "initial" }
      );
      
      // Track user message for refinement
      const refinementState = synchronizedStateManager.getState(testSessionId)!;
      await incrementalStateTracker.trackMessage(
        testSessionId,
        new HumanMessage("Add validation step"),
        refinementState,
        testConfig
      );
      
      // Add refined workflow
      const workflow2 = {
        id: "invoice-workflow",
        name: "Invoice Processing",
        states: [
          { name: "Start", type: "operation" },
          { name: "Validate", type: "operation" },
          { name: "End", type: "end" },
        ],
      };
      
      await synchronizedStateManager.addWorkflowRevision(
        testSessionId,
        workflow2,
        "Add validation step",
        { source: "refinement" }
      );
      
      // Verify revisions
      const revisions = workflowRevisionManager.getRevisions(testSessionId);
      expect(revisions).toHaveLength(2);
      expect(revisions[1].changes).toContain("Added state: Validate");
      
      // Force save everything
      await incrementalStateTracker.forceSaveAll();
      await synchronizedStateManager.forceSave(testSessionId);
      
      // Verify persistence
      const checkpoint = await hybridCheckpointer.getTuple(testConfig);
      expect(checkpoint).toBeDefined();
      
      const persistedState = checkpoint![0].channel_values as ConversationState;
      expect(persistedState.workflowDrafts).toHaveLength(2);
      expect(persistedState.currentWorkflowVersion).toBe(2);
      
      // Cleanup
      await synchronizedStateManager.clearSession(testSessionId);
    });
  });
});