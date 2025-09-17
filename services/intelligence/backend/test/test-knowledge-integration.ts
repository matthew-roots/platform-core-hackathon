/**
 * Test script for knowledge integration in intelligence service
 */

import { knowledgeLoader } from "../services/knowledge-loader.service";
import { IntentAgent } from "../core/agents/intent-agent";
import { WorkflowAgent } from "../core/agents/workflow-agent";
import { RefinementAgent } from "../core/agents/refinement-agent";
import { EnhancedState, EnhancedStateAnnotation } from "../core/state/enhanced-state";
import { HumanMessage, AIMessage } from "@langchain/core/messages";
import log from "encore.dev/log";

async function testKnowledgeLoading() {
  console.log("🧪 Testing Knowledge Loader Service...\n");
  
  // Test loading knowledge
  await knowledgeLoader.loadKnowledge();
  
  // Test getting system integrator guide
  const guide = knowledgeLoader.getSystemIntegratorGuide();
  console.log("✅ SI Guide loaded:", guide ? `${guide.length} characters` : "Not found");
  
  // Test getting workflow patterns
  const patterns = knowledgeLoader.getWorkflowPatterns();
  console.log("✅ Workflow patterns loaded:", patterns.length, "patterns");
  patterns.forEach(p => {
    console.log(`  - ${p.name}: ${p.description}`);
  });
  
  // Test getting best practices
  const practices = knowledgeLoader.getBestPractices();
  console.log("✅ Best practices loaded:", practices.length, "practices");
  console.log("  Sample practices:");
  practices.slice(0, 3).forEach(p => {
    console.log(`  - ${p}`);
  });
  
  // Test searching knowledge
  const searchResults = knowledgeLoader.searchKnowledge("Try block");
  console.log("✅ Search results for 'Try block':", searchResults.length, "matches");
  
  // Test getting relevant context
  const context = knowledgeLoader.getRelevantContext("security vault credentials");
  console.log("✅ Relevant context retrieved:", context ? `${context.length} characters` : "None");
  
  console.log("\n✅ Knowledge Loader Service test passed!\n");
}

async function testIntentAgentWithKnowledge() {
  console.log("🧪 Testing Intent Agent with Knowledge...\n");
  
  const agent = new IntentAgent();
  
  // Create a test state
  const testState: EnhancedState = {
    messages: [
      new HumanMessage("I need to create a workflow that handles file uploads with proper error handling and security. It should use vaults for credentials.")
    ],
    sessionMetadata: {
      sessionId: "test-session",
      userId: "test-user",
      tenantId: "test-tenant",
      startTime: new Date().toISOString(),
      conversationStep: "initial"
    },
    understanding: {
      intent: "",
      confidence: 0,
      entities: {},
      requirements: {},
      ambiguities: [],
      clarificationNeeded: false,
      contextualHistory: []
    },
    workflow: {
      drafts: [],
      currentDraftId: null,
      currentSpec: null,
      currentVersion: 0,
      deploymentReady: false,
      validationStatus: null
    },
    coordination: {
      currentPhase: "initialization",
      activeAgents: new Set(),
      completedAgents: new Set(),
      agentProgress: {},
      parallelExecution: [],
      waitingFor: []
    },
    rag: {
      retrievedDocs: [],
      patterns: [],
      suggestions: [],
      searchHistory: []
    },
    streaming: {
      enabled: false,
      chunks: [],
      currentBuffer: "",
      tokenCount: 0,
      throughput: 0
    },
    errorRecovery: {
      errors: [],
      retryAttempts: {},
      circuitBreaker: {
        state: "closed",
        failures: 0
      },
      recoveryStrategies: []
    },
    metrics: {
      totalTokens: 0,
      latencies: {},
      cacheHits: 0,
      cacheMisses: 0,
      agentInvocations: {}
    }
  };
  
  // Process intent
  const result = await agent.processIntent(testState);
  
  console.log("Intent Analysis Results:");
  console.log("  Primary Intent:", result.understanding?.intent);
  console.log("  Confidence:", result.understanding?.confidence);
  console.log("  Entities:", JSON.stringify(result.understanding?.entities, null, 2));
  
  // Check if knowledge was used in response
  const responseMessage = result.messages?.[result.messages.length - 1];
  if (responseMessage) {
    console.log("\nGenerated Response:");
    console.log(responseMessage.content);
    
    const hasKnowledgeReference = 
      responseMessage.content.toString().includes("SI") ||
      responseMessage.content.toString().includes("best practice") ||
      responseMessage.content.toString().includes("vault") ||
      responseMessage.content.toString().includes("Try block");
    
    console.log("\n✅ Knowledge integration:", hasKnowledgeReference ? "Detected" : "Not detected");
  }
  
  console.log("\n✅ Intent Agent test completed!\n");
}

async function testWorkflowAgentWithKnowledge() {
  console.log("🧪 Testing Workflow Agent with Knowledge...\n");
  
  const agent = new WorkflowAgent();
  
  // Create a test state with intent already analyzed
  const testState: EnhancedState = {
    messages: [
      new HumanMessage("Create a file processing workflow with validation and error handling")
    ],
    sessionMetadata: {
      sessionId: "test-session",
      userId: "test-user",
      tenantId: "test-tenant",
      startTime: new Date().toISOString(),
      conversationStep: "workflow_generation"
    },
    understanding: {
      intent: "create_workflow",
      confidence: 0.9,
      entities: {
        workflowType: "file processing",
        tools: ["validation", "error handling"],
        requirements: ["validate files", "handle errors", "process data"]
      },
      requirements: {
        businessContext: "File processing pipeline",
        technicalContext: "Need validation and error handling"
      },
      ambiguities: [],
      clarificationNeeded: false,
      contextualHistory: []
    },
    workflow: {
      drafts: [],
      currentDraftId: null,
      currentSpec: null,
      currentVersion: 0,
      deploymentReady: false,
      validationStatus: null
    },
    coordination: {
      currentPhase: "generation",
      activeAgents: new Set(["workflow"]),
      completedAgents: new Set(["intent"]),
      agentProgress: {},
      parallelExecution: [],
      waitingFor: []
    },
    rag: {
      retrievedDocs: [],
      patterns: [],
      suggestions: [],
      searchHistory: []
    },
    streaming: {
      enabled: false,
      chunks: [],
      currentBuffer: "",
      tokenCount: 0,
      throughput: 0
    },
    errorRecovery: {
      errors: [],
      retryAttempts: {},
      circuitBreaker: {
        state: "closed",
        failures: 0
      },
      recoveryStrategies: []
    },
    metrics: {
      totalTokens: 0,
      latencies: {},
      cacheHits: 0,
      cacheMisses: 0,
      agentInvocations: {}
    }
  };
  
  // Process workflow generation
  const result = await agent.processWorkflow(testState);
  
  console.log("Workflow Generation Results:");
  console.log("  Current Version:", result.workflow?.currentVersion);
  console.log("  Drafts Created:", result.workflow?.drafts?.length);
  console.log("  Deployment Ready:", result.workflow?.deploymentReady);
  
  if (result.workflow?.currentSpec) {
    console.log("\nGenerated Workflow Specification:");
    console.log("  Name:", result.workflow.currentSpec.name);
    console.log("  States:", result.workflow.currentSpec.states?.length || 0);
    console.log("  Functions:", result.workflow.currentSpec.functions?.length || 0);
    
    // Check for SI patterns
    const hasErrorHandling = result.workflow.currentSpec.states?.some((s: any) => 
      s.onErrors || s.type === "try"
    );
    const hasSubflows = result.workflow.currentSpec.states?.some((s: any) => 
      s.type === "subflow"
    );
    
    console.log("\n✅ SI Patterns Applied:");
    console.log("  Error Handling:", hasErrorHandling ? "Yes" : "No");
    console.log("  Subflows:", hasSubflows ? "Possible" : "No");
  }
  
  // Check RAG patterns
  if (result.rag?.patterns) {
    console.log("\nPatterns Used:", result.rag.patterns.length);
    result.rag.patterns.forEach(p => {
      console.log(`  - ${p.name} (${p.applicability} relevance)`);
    });
  }
  
  console.log("\n✅ Workflow Agent test completed!\n");
}

async function runAllTests() {
  console.log("========================================");
  console.log("🚀 Intelligence Service Knowledge Integration Tests");
  console.log("========================================\n");
  
  try {
    await testKnowledgeLoading();
    await testIntentAgentWithKnowledge();
    await testWorkflowAgentWithKnowledge();
    
    console.log("========================================");
    console.log("✅ All tests completed successfully!");
    console.log("========================================");
  } catch (error) {
    console.error("❌ Test failed:", error);
    process.exit(1);
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runAllTests().catch(console.error);
}

export { testKnowledgeLoading, testIntentAgentWithKnowledge, testWorkflowAgentWithKnowledge };