/**
 * Test script to verify refinement agent routing is working correctly
 */

// Simple test without Encore dependencies

// Mock detectRefinementIntent function
function detectRefinementIntent(message, state) {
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

// Test 1: Check detectRefinementIntent with new state structure
function testDetectRefinementIntent() {
  console.log("Testing detectRefinementIntent with enhanced state...\n");

  // Create a state with workflow drafts using new structure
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
  const testCases = [
    { message: "Add error handling to the workflow", expected: true },
    { message: "Also include a notification step", expected: true },
    { message: "Make sure to handle timeouts", expected: true },
    { message: "Tell me about the workflow", expected: false },
    { message: "Create a new workflow", expected: false },
  ];

  console.log("State has drafts:", state.workflow.drafts.length);
  console.log();

  testCases.forEach(({ message, expected }) => {
    const result = detectRefinementIntent(message, state);
    const passed = result === expected ? "✅" : "❌";
    console.log(`${passed} "${message}"`);
    console.log(`   Expected: ${expected}, Got: ${result}`);
  });

  // Test with old state structure for backward compatibility
  console.log("\nTesting backward compatibility with old state structure...");
  const oldState: any = {
    workflowDrafts: [{
      version: 1,
      generatedAt: new Date().toISOString(),
      triggerMessage: "Create workflow",
      specification: {},
      changes: [],
    }]
  };

  const backwardResult = detectRefinementIntent("Add retry logic", oldState);
  console.log(`Backward compatibility: ${backwardResult ? "✅ PASS" : "❌ FAIL"}`);
}

// Test 2: Check supervisor routing logic
async function testSupervisorRouting() {
  console.log("\n\nTesting Supervisor Routing Logic...\n");

  // Mock supervisor decision based on state
  const testScenarios = [
    {
      name: "No intent → should route to intent agent",
      state: {
        understanding: { intent: null, confidence: 0 },
        workflow: { drafts: [] },
      },
      expectedRoute: "intent",
    },
    {
      name: "Clear intent, no workflow → should route to workflow agent",
      state: {
        understanding: { intent: "create_workflow", confidence: 0.9 },
        workflow: { drafts: [] },
      },
      expectedRoute: "workflow",
    },
    {
      name: "Has workflow, refinement message → should route to refinement agent",
      state: {
        understanding: { intent: "modify_workflow", confidence: 0.8 },
        workflow: { 
          drafts: [{
            id: "draft-1",
            version: 1,
            specification: {},
            changes: [],
          }],
        },
      },
      message: "Add error handling to the workflow",
      expectedRoute: "refinement",
    },
    {
      name: "Has workflow, no refinement → should route to validation",
      state: {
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
      },
      message: "looks good",
      expectedRoute: "validation",
    },
  ];

  for (const scenario of testScenarios) {
    console.log(`Testing: ${scenario.name}`);
    
    // Simulate routing decision
    let route = "unknown";
    
    if (!scenario.state.understanding?.intent || scenario.state.understanding.confidence < 0.7) {
      route = "intent";
    } else if (scenario.message && detectRefinementIntent(scenario.message, scenario.state as any)) {
      route = "refinement";
    } else if (!scenario.state.workflow?.drafts || scenario.state.workflow.drafts.length === 0) {
      route = "workflow";
    } else if (!scenario.state.coordination?.completedAgents?.has("validation")) {
      route = "validation";
    }
    
    const passed = route === scenario.expectedRoute ? "✅" : "❌";
    console.log(`${passed} Expected: ${scenario.expectedRoute}, Got: ${route}\n`);
  }
}

// Run tests
console.log("=".repeat(50));
console.log("REFINEMENT AGENT ROUTING TEST");
console.log("=".repeat(50));

testDetectRefinementIntent();
testSupervisorRouting().catch(console.error);

console.log("\n" + "=".repeat(50));
console.log("TEST COMPLETE");
console.log("=".repeat(50));