import { describe, expect, test } from "vitest";
import { serialize, deserialize } from "../../lib/workflow-transformer";
import type { WorkflowContext } from "../../lib/workflow-transformer";

describe("DSL Serialization - Canvas to DSL", () => {
  test("should serialize simple linear workflow correctly", () => {
    const context: WorkflowContext = {
      nodes: [
        {
          id: "trigger-1",
          type: "custom",
          position: { x: 100, y: 100 },
          data: {
            label: "Manual File Upload",
            type: "trigger/manual_file_upload@1.0.0",
            config: {
              output: {
                files: [{ storageId: "test-blob-123", name: "test.pdf" }]
              }
            }
          }
        },
        {
          id: "step-1",
          type: "custom", 
          position: { x: 350, y: 100 },
          data: {
            label: "Classification",
            type: "igpt/classification@1.0.0",
            config: {
              input: {
                document: "$input.blob_url",
                prompt: "Classify this document"
              },
              output: {
                classification_result: "result"
              }
            }
          }
        },
        {
          id: "step-2",
          type: "custom",
          position: { x: 600, y: 100 },
          data: {
            label: "HTTP Request",
            type: "http@1.0.0",
            config: {
              input: {
                url: "https://api.example.com/process",
                method: "POST",
                body: {
                  data: "$step-1.classification_result"
                }
              },
              output: {
                response: "api_response"
              }
            }
          }
        }
      ],
      edges: [
        {
          id: "edge-1",
          source: "trigger-1",
          target: "step-1",
          type: "default"
        },
        {
          id: "edge-2", 
          source: "step-1",
          target: "step-2",
          type: "default"
        }
      ],
      latestNodeId: "step-2",
      selectedNodeId: null
    };

    const result = serialize(context);

    // Verify basic structure
    expect(result.workflow.document.dsl).toBe("1.0.0");
    expect(result.workflow.document.name).toBe("FNOL");
    expect(result.workflow.document.namespace).toBe("default");
    
    // Should have 2 steps (trigger excluded from DSL)
    expect(result.workflow.do).toHaveLength(2);
    
    // Verify first step (Classification)
    const classificationStep = result.workflow.do[0];
    expect(classificationStep).toHaveProperty("Classification");
    expect(classificationStep.Classification.call).toBe("igpt/classification@1.0.0");
    expect(classificationStep.Classification.with).toEqual({
      document: "$input.blob_url",
      prompt: "Classify this document"
    });
    expect(classificationStep.Classification.export.as).toEqual({
      classification_result: "result"
    });
    expect(classificationStep.Classification.then).toBe("HTTP Request");

    // Verify second step (HTTP Request)
    const httpStep = result.workflow.do[1];
    expect(httpStep).toHaveProperty("HTTP Request");
    expect(httpStep["HTTP Request"].call).toBe("http@1.0.0");
    expect(httpStep["HTTP Request"].with).toEqual({
      url: "https://api.example.com/process",
      method: "POST",
      body: {
        data: "$step-1.classification_result"
      }
    });
  });

  test("should serialize conditional if workflow correctly", () => {
    const context: WorkflowContext = {
      nodes: [
        {
          id: "step-1",
          type: "custom",
          position: { x: 100, y: 100 },
          data: {
            label: "Check Status",
            type: "control/if@1.0.0",
            config: {
              input: {
                leftOperand: "$input.status",
                operator: "equals",
                rightOperand: "approved"
              }
            }
          }
        },
        {
          id: "step-2",
          type: "custom",
          position: { x: 300, y: 50 },
          data: {
            label: "Process Approval",
            type: "http@1.0.0",
            config: {
              input: { action: "approve" }
            }
          }
        },
        {
          id: "step-3",
          type: "custom",
          position: { x: 300, y: 150 },
          data: {
            label: "Process Rejection",
            type: "http@1.0.0",
            config: {
              input: { action: "reject" }
            }
          }
        }
      ],
      edges: [
        {
          id: "edge-1",
          source: "step-1",
          target: "step-2",
          sourceHandle: "true",
          type: "default"
        },
        {
          id: "edge-2",
          source: "step-1", 
          target: "step-3",
          sourceHandle: "false",
          type: "default"
        }
      ],
      latestNodeId: "step-3",
      selectedNodeId: null
    };

    const result = serialize(context);

    expect(result.workflow.do).toHaveLength(3);

    // Verify if step
    const ifStep = result.workflow.do[0];
    expect(ifStep).toHaveProperty("Check Status");
    expect(ifStep["Check Status"].if).toBe("$input.status == approved");
    expect(ifStep["Check Status"].then).toBe("step-2");
    expect(ifStep["Check Status"].else).toBe("step-3");

    // Verify branches
    const approvalStep = result.workflow.do[1];
    expect(approvalStep).toHaveProperty("Process Approval");
    
    const rejectionStep = result.workflow.do[2];
    expect(rejectionStep).toHaveProperty("Process Rejection");
  });

  test("should serialize switch workflow correctly", () => {
    const context: WorkflowContext = {
      nodes: [
        {
          id: "switch-1",
          type: "custom",
          position: { x: 100, y: 100 },
          data: {
            label: "Document Type Switch",
            type: "control/conditional_switch@1.0.0",
            config: {
              cases: [
                { name: "invoice", condition: "$classification.type == 'invoice'" },
                { name: "contract", condition: "$classification.type == 'contract'" },
                { name: "default", condition: "true" }
              ]
            }
          }
        },
        {
          id: "invoice-handler",
          type: "custom",
          position: { x: 300, y: 50 },
          data: {
            label: "Process Invoice",
            type: "igpt/classification@1.0.0",
            config: {
              input: { document_type: "invoice" }
            }
          }
        },
        {
          id: "contract-handler",
          type: "custom",
          position: { x: 300, y: 150 },
          data: {
            label: "Process Contract",
            type: "igpt/classification@1.0.0",
            config: {
              input: { document_type: "contract" }
            }
          }
        }
      ],
      edges: [
        {
          id: "edge-1",
          source: "switch-1",
          target: "invoice-handler",
          sourceHandle: "invoice",
          type: "default"
        },
        {
          id: "edge-2",
          source: "switch-1",
          target: "contract-handler", 
          sourceHandle: "contract",
          type: "default"
        }
      ],
      latestNodeId: "contract-handler",
      selectedNodeId: null
    };

    const result = serialize(context);

    expect(result.workflow.do).toHaveLength(3);

    // Verify switch step
    const switchStep = result.workflow.do[0];
    expect(switchStep).toHaveProperty("Document Type Switch");
    expect(switchStep["Document Type Switch"].switch).toHaveLength(2);
    
    // Check switch cases
    const switchCases = switchStep["Document Type Switch"].switch;
    expect(switchCases[0]).toHaveProperty("invoice");
    expect(switchCases[0].invoice.when).toBe("$classification.type == 'invoice'");
    expect(switchCases[0].invoice.then).toBe("invoice-handler");
    
    expect(switchCases[1]).toHaveProperty("contract");
    expect(switchCases[1].contract.when).toBe("$classification.type == 'contract'");
    expect(switchCases[1].contract.then).toBe("contract-handler");
  });

  test("should handle nodes with no outgoing edges", () => {
    const context: WorkflowContext = {
      nodes: [
        {
          id: "step-1",
          type: "custom",
          position: { x: 100, y: 100 },
          data: {
            label: "Final Step",
            type: "http@1.0.0",
            config: {
              input: { action: "complete" },
              output: { result: "final_result" }
            }
          }
        }
      ],
      edges: [],
      latestNodeId: "step-1",
      selectedNodeId: null
    };

    const result = serialize(context);

    expect(result.workflow.do).toHaveLength(1);
    
    const step = result.workflow.do[0];
    expect(step).toHaveProperty("Final Step");
    expect(step["Final Step"]).not.toHaveProperty("then");
  });

  test("should skip trigger nodes in DSL output", () => {
    const context: WorkflowContext = {
      nodes: [
        {
          id: "trigger-1",
          type: "custom",
          position: { x: 100, y: 100 },
          data: {
            label: "Manual File Upload",
            type: "trigger/manual_file_upload@1.0.0",
            config: {
              output: { files: [] }
            }
          }
        },
        {
          id: "trigger-2", 
          type: "custom",
          position: { x: 100, y: 200 },
          data: {
            label: "Trigger Rule",
            type: "trigger/trigger_rule@1.0.0",
            config: {}
          }
        },
        {
          id: "step-1",
          type: "custom",
          position: { x: 350, y: 100 },
          data: {
            label: "Process Data",
            type: "http@1.0.0",
            config: {
              input: { data: "$input.data" }
            }
          }
        }
      ],
      edges: [
        {
          id: "edge-1",
          source: "trigger-1",
          target: "step-1",
          type: "default"
        }
      ],
      latestNodeId: "step-1",
      selectedNodeId: null
    };

    const result = serialize(context);

    // Should only have 1 step (triggers excluded)
    expect(result.workflow.do).toHaveLength(1);
    expect(result.workflow.do[0]).toHaveProperty("Process Data");
  });

  test("should handle empty workflow", () => {
    const context: WorkflowContext = {
      nodes: [],
      edges: [],
      latestNodeId: null,
      selectedNodeId: null
    };

    const result = serialize(context);

    expect(result.workflow.do).toHaveLength(0);
    expect(result.workflow.document.name).toBe("FNOL");
  });

  test("should handle complex workflow with multiple paths", () => {
    const context: WorkflowContext = {
      nodes: [
        {
          id: "start",
          type: "custom",
          position: { x: 100, y: 100 },
          data: {
            label: "Initial Processing",
            type: "igpt/classification@1.0.0",
            config: {
              input: { document: "$input.blob_url" },
              output: { classification: "doc_type" }
            }
          }
        },
        {
          id: "condition",
          type: "custom",
          position: { x: 350, y: 100 },
          data: {
            label: "Check Type",
            type: "control/if@1.0.0",
            config: {
              input: {
                leftOperand: "$start.doc_type",
                operator: "equals", 
                rightOperand: "important"
              }
            }
          }
        },
        {
          id: "high-priority",
          type: "custom",
          position: { x: 600, y: 50 },
          data: {
            label: "High Priority Handler",
            type: "execution/human_in_loop@1.0.0",
            config: {
              input: { priority: "high" }
            }
          }
        },
        {
          id: "low-priority",
          type: "custom",
          position: { x: 600, y: 150 },
          data: {
            label: "Auto Process",
            type: "http@1.0.0",
            config: {
              input: { auto: true }
            }
          }
        },
        {
          id: "final",
          type: "custom",
          position: { x: 850, y: 100 },
          data: {
            label: "Final Step",
            type: "http@1.0.0",
            config: {
              input: { action: "complete" }
            }
          }
        }
      ],
      edges: [
        { id: "e1", source: "start", target: "condition", type: "default" },
        { id: "e2", source: "condition", target: "high-priority", sourceHandle: "true", type: "default" },
        { id: "e3", source: "condition", target: "low-priority", sourceHandle: "false", type: "default" },
        { id: "e4", source: "high-priority", target: "final", type: "default" },
        { id: "e5", source: "low-priority", target: "final", type: "default" }
      ],
      latestNodeId: "final",
      selectedNodeId: null
    };

    const result = serialize(context);

    expect(result.workflow.do).toHaveLength(5);
    
    // Verify structure - note that the order depends on traversal algorithm
    const steps = result.workflow.do;
    expect(steps[0]).toHaveProperty("Initial Processing");
    expect(steps[1]).toHaveProperty("Check Type");
    expect(steps[2]).toHaveProperty("High Priority Handler");
    expect(steps[3]).toHaveProperty("Final Step");
    expect(steps[4]).toHaveProperty("Auto Process");

    // Verify connections
    expect(steps[0]["Initial Processing"].then).toBe("Check Type");
    expect(steps[1]["Check Type"].if).toBe("$start.doc_type == important");
    expect(steps[1]["Check Type"].then).toBe("high-priority");
    expect(steps[1]["Check Type"].else).toBe("low-priority");
  });
});

describe("DSL Deserialization - DSL to Canvas", () => {
  test("should deserialize simple workflow correctly", () => {
    const dsl = {
      workflow: {
        document: {
          dsl: "1.0.0",
          namespace: "default",
          name: "Test Workflow",
          version: "1.0.0"
        },
        do: [
          {
            "Step 1": {
              call: "http@1.0.0",
              with: { url: "https://api.example.com" },
              export: { as: { response: "result" } },
              metadata: { type: "module" },
              then: "Step 2"
            }
          },
          {
            "Step 2": {
              call: "igpt/classification@1.0.0", 
              with: { document: "$Step 1.result" },
              metadata: { type: "module" }
            }
          }
        ]
      }
    };

    const result = deserialize(dsl);

    expect(result.nodes).toHaveLength(2);
    expect(result.edges).toHaveLength(1);

    // Verify first node
    const step1 = result.nodes![0];
    expect(step1.id).toBe("Step 1");
    expect(step1.data.type).toBe("http@1.0.0");
    expect(step1.data.config?.input).toEqual({ url: "https://api.example.com" });
    expect(step1.data.config?.output).toEqual({ response: "result" });

    // Verify edge
    const edge = result.edges![0];
    expect(edge.source).toBe("Step 1");
    expect(edge.target).toBe("Step 2");
  });

  test("should deserialize conditional if workflow correctly", () => {
    const dsl = {
      workflow: {
        document: {
          dsl: "1.0.0",
          namespace: "default", 
          name: "Conditional Test",
          version: "1.0.0"
        },
        do: [
          {
            "Check Condition": {
              if: "$input.status == approved",
              then: "Approve",
              else: "Reject"
            }
          },
          {
            "Approve": {
              call: "http@1.0.0",
              with: { action: "approve" },
              metadata: { type: "module" }
            }
          },
          {
            "Reject": {
              call: "http@1.0.0", 
              with: { action: "reject" },
              metadata: { type: "module" }
            }
          }
        ]
      }
    };

    const result = deserialize(dsl);

    expect(result.nodes).toHaveLength(3);
    expect(result.edges).toHaveLength(2);

    // Verify if node
    const ifNode = result.nodes!.find(n => n.id === "Check Condition");
    expect(ifNode?.data.type).toBe("control/if@1.0.0");
    expect(ifNode?.data.config?.cases).toEqual([
      { name: "true", condition: "true" },
      { name: "false", condition: "false" }
    ]);

    // Verify edges
    const trueEdge = result.edges!.find(e => e.sourceHandle === "true");
    const falseEdge = result.edges!.find(e => e.sourceHandle === "false");
    
    expect(trueEdge?.target).toBe("Approve");
    expect(falseEdge?.target).toBe("Reject");
  });
});
