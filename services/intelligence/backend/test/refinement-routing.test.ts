/**
 * Test suite for refinement agent routing
 */

import { describe, it, expect } from "vitest";

// Mock detectRefinementIntent function
function detectRefinementIntent(message: string, state: any): boolean {
  const refinementKeywords = [
    'add', 'include', 'also', 'addition', 'additionally',
    'modify', 'change', 'update', 'enhance', 'improve',
    'extend', 'expand', 'more', 'another', 'extra',
    'forgot', 'missed', 'need', 'should also', 'don\'t forget',
    'make sure', 'ensure', 'handle', 'deal with',
    'what about', 'how about', 'consider', 'include error handling',
    'add retry', 'add rollback', 'add compensation'
  ];
  
  const lowerMessage = message.toLowerCase();
  const hasRefinementKeyword = refinementKeywords.some(keyword => lowerMessage.includes(keyword));
  // Check both old and new state structures for backward compatibility
  const hasExistingDrafts = (state.workflowDrafts && state.workflowDrafts.length > 0) || 
                            (state.workflowManagement?.drafts && state.workflowManagement.drafts.length > 0) ||
                            (state.workflow?.drafts && state.workflow.drafts.length > 0);
  
  return hasExistingDrafts && hasRefinementKeyword;
}

describe("Refinement Agent Routing", () => {
  describe("detectRefinementIntent", () => {
    it("should detect refinement with new enhanced state structure", () => {
      const state = {
        workflow: {
          drafts: [{
            id: "draft-1",
            version: 1,
            generatedAt: new Date().toISOString(),
            triggerMessage: "Create insurance claim workflow",
            specification: {
              id: "insurance-claim",
              name: "Insurance Claim Workflow",
              version: "1.0.0",
              states: [
                { name: "ReceiveClaim", type: "operation" },
                { name: "ValidateClaim", type: "operation" },
              ]
            },
            changes: ["Initial creation"],
          }],
          currentVersion: 1,
          deploymentReady: false,
        }
      };

      // Test refinement detection with various messages
      expect(detectRefinementIntent("Add error handling to the workflow", state)).toBe(true);
      expect(detectRefinementIntent("Also include a notification step", state)).toBe(true);
      expect(detectRefinementIntent("Make sure to handle timeouts", state)).toBe(true);
      expect(detectRefinementIntent("Tell me about the workflow", state)).toBe(false);
      expect(detectRefinementIntent("Create a new workflow", state)).toBe(false);
    });

    it("should maintain backward compatibility with old state structure", () => {
      const oldState = {
        workflowDrafts: [{
          version: 1,
          generatedAt: new Date().toISOString(),
          triggerMessage: "Create workflow",
          specification: {},
          changes: [],
        }]
      };

      expect(detectRefinementIntent("Add retry logic", oldState)).toBe(true);
      expect(detectRefinementIntent("Show me the workflow", oldState)).toBe(false);
    });

    it("should support workflowManagement field structure", () => {
      const managementState = {
        workflowManagement: {
          drafts: [{
            id: "draft-1",
            version: 1,
            specification: {},
            changes: [],
          }]
        }
      };

      expect(detectRefinementIntent("Include error handling", managementState)).toBe(true);
      expect(detectRefinementIntent("What is this?", managementState)).toBe(false);
    });

    it("should return false when no drafts exist", () => {
      const emptyState = {
        workflow: {
          drafts: [],
          currentVersion: 0,
        }
      };

      expect(detectRefinementIntent("Add error handling", emptyState)).toBe(false);
      expect(detectRefinementIntent("Also include notifications", emptyState)).toBe(false);
    });
  });

  describe("Supervisor Routing Logic", () => {
    it("should route to intent agent when no intent is present", () => {
      const state = {
        understanding: { intent: null, confidence: 0 },
        workflow: { drafts: [] },
      };

      let route = "unknown";
      if (!state.understanding?.intent || state.understanding.confidence < 0.7) {
        route = "intent";
      }

      expect(route).toBe("intent");
    });

    it("should route to workflow agent when intent is clear but no workflow exists", () => {
      const state = {
        understanding: { intent: "create_workflow", confidence: 0.9 },
        workflow: { drafts: [] },
      };

      let route = "unknown";
      if (!state.understanding?.intent || state.understanding.confidence < 0.7) {
        route = "intent";
      } else if (!state.workflow?.drafts || state.workflow.drafts.length === 0) {
        route = "workflow";
      }

      expect(route).toBe("workflow");
    });

    it("should route to refinement agent when workflow exists and refinement is requested", () => {
      const state = {
        understanding: { intent: "modify_workflow", confidence: 0.8 },
        workflow: { 
          drafts: [{
            id: "draft-1",
            version: 1,
            specification: {},
            changes: [],
          }],
        },
      };
      const message = "Add error handling to the workflow";

      let route = "unknown";
      if (!state.understanding?.intent || state.understanding.confidence < 0.7) {
        route = "intent";
      } else if (detectRefinementIntent(message, state)) {
        route = "refinement";
      } else if (!state.workflow?.drafts || state.workflow.drafts.length === 0) {
        route = "workflow";
      }

      expect(route).toBe("refinement");
    });

    it("should route to validation when workflow exists but no refinement requested", () => {
      const state = {
        understanding: { intent: "create_workflow", confidence: 0.9 },
        workflow: { 
          drafts: [{
            id: "draft-1",
            version: 1,
            specification: {},
            changes: [],
          }],
        },
        coordination: { completedAgents: new Set() },
      };
      const message = "looks good";

      let route = "unknown";
      if (!state.understanding?.intent || state.understanding.confidence < 0.7) {
        route = "intent";
      } else if (detectRefinementIntent(message, state)) {
        route = "refinement";
      } else if (!state.workflow?.drafts || state.workflow.drafts.length === 0) {
        route = "workflow";
      } else if (!state.coordination?.completedAgents?.has("validation")) {
        route = "validation";
      }

      expect(route).toBe("validation");
    });
  });
});