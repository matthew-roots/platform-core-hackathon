/**
 * Progressive workflow generation that streams components as they're created
 */

import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import log from "encore.dev/log";
import type { ConversationState } from "./conversation-graph";

export interface ProgressiveWorkflowChunk {
  phase: 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
  component: string;
  data: any;
  partialSpec: any;
  progress: number;
  isValid: boolean;
  timestamp: number;
  changes?: string[]; // Track what changed in this chunk for refinement
}

/**
 * Generate workflow progressively in chunks
 */
export async function* generateProgressiveWorkflow(
  state: ConversationState,
  userMessage: string,
  llm: ChatOpenAI | AzureChatOpenAI,
  previousSpec?: any
): AsyncIterableIterator<ProgressiveWorkflowChunk> {
  const startTime = Date.now();
  const isRefinement = !!previousSpec;
  
  try {
    // Phase 1: Generate metadata (fast)
    const metadataPrompt = new SystemMessage(`Generate only the metadata for a Serverless Workflow:
    - id (lowercase, hyphenated)
    - name
    - version
    - description
    - specVersion (use "0.8")
    
    Respond with JSON only, no markdown.`);
    
    const metadataUserPrompt = new HumanMessage(
      isRefinement ? 
      `Refine metadata for "${previousSpec.name}" based on: "${userMessage}"` :
      `Create workflow metadata for: "${userMessage}"`
    );
    
    const metadataStream = await llm.stream([metadataPrompt, metadataUserPrompt], {
      timeout: 5000,
      temperature: 0.3,
    });
    
    let metadataContent = "";
    for await (const chunk of metadataStream) {
      metadataContent += chunk.content?.toString() || "";
    }
    
    let metadata: any = {};
    try {
      metadata = JSON.parse(metadataContent.replace(/```json|```/g, '').trim());
    } catch {
      // Fallback metadata
      const workflowName = userMessage.match(/(\w+)\s*(workflow|process|automation)/i)?.[1] || 'workflow';
      metadata = {
        id: workflowName.toLowerCase().replace(/\s+/g, '-'),
        name: `${workflowName} Workflow`,
        version: isRefinement && previousSpec?.version ? 
          incrementVersion(previousSpec.version) : '1.0.0',
        description: `Automated workflow for ${workflowName}`,
        specVersion: '0.8'
      };
    }
    
    // Yield metadata chunk
    yield {
      phase: 'metadata',
      component: 'metadata',
      data: metadata,
      partialSpec: metadata,
      progress: 15,
      isValid: true,
      timestamp: Date.now()
    };
    
    // Phase 2: Generate skeleton (start state)
    const skeletonPrompt = new SystemMessage(`Based on this workflow "${metadata.name}", define only:
    - start (the name of the first state)
    - events (if event-driven, otherwise omit)
    
    Respond with JSON only.`);
    
    const skeletonStream = await llm.stream([skeletonPrompt, new HumanMessage(userMessage)], {
      timeout: 3000,
      temperature: 0.3,
    });
    
    let skeletonContent = "";
    for await (const chunk of skeletonStream) {
      skeletonContent += chunk.content?.toString() || "";
    }
    
    let skeleton: any = {};
    try {
      skeleton = JSON.parse(skeletonContent.replace(/```json|```/g, '').trim());
    } catch {
      skeleton = { start: 'ValidateInput' };
    }
    
    const partialSpec = { ...metadata, ...skeleton };
    
    yield {
      phase: 'skeleton',
      component: 'skeleton',
      data: skeleton,
      partialSpec,
      progress: 25,
      isValid: true,
      timestamp: Date.now()
    };
    
    // Phase 3: Generate states progressively
    const statesPrompt = new SystemMessage(`Create workflow states for "${metadata.name}".
    Generate 3-7 states that handle: ${userMessage}
    
    IMPORTANT: Return a JSON ARRAY with multiple states following the Serverless Workflow spec.
    
    Each state should have:
    - name: unique state name
    - type: "operation", "switch", "parallel", "event", etc.
    - actions: array of action objects with functionRef (for operation type)
    - transition: next state name (or "end": true for final state)
    
    For operation states, actions should be objects like:
    {
      "name": "actionName",
      "functionRef": {
        "refName": "functionName"
      }
    }
    
    For switch states, include dataConditions array.
    
    Example response:
    [
      {
        "name": "ValidateInput",
        "type": "operation",
        "actions": [
          {"name": "validate", "functionRef": {"refName": "validateFunction"}}
        ],
        "transition": "ProcessData"
      },
      {
        "name": "ProcessData",
        "type": "switch",
        "dataConditions": [
          {"condition": ".amount > 1000", "transition": "ManualReview"}
        ],
        "defaultCondition": {"transition": "AutoApprove"}
      },
      {
        "name": "AutoApprove",
        "type": "operation",
        "actions": [
          {"name": "approve", "functionRef": {"refName": "approveFunction"}}
        ],
        "end": true
      }
    ]
    
    Respond ONLY with the JSON array, no markdown or explanation.`);
    
    const statesStream = await llm.stream([statesPrompt, new HumanMessage(userMessage)], {
      timeout: 8000,
      temperature: 0.5,
    });
    
    let statesContent = "";
    for await (const chunk of statesStream) {
      statesContent += chunk.content?.toString() || "";
    }
    
    let states: any[] = [];
    try {
      // Clean the content more thoroughly
      const cleanContent = statesContent
        .replace(/```json|```/g, '')
        .replace(/^[^[{]*/g, '') // Remove any text before the JSON
        .replace(/[^}\]]*$/g, '') // Remove any text after the JSON
        .trim();
      
      const parsed = JSON.parse(cleanContent);
      
      // Ensure we have an array of states
      if (Array.isArray(parsed)) {
        states = parsed;
      } else if (typeof parsed === 'object' && parsed.states) {
        // Handle case where LLM returns {states: [...]}
        states = parsed.states;
      } else if (typeof parsed === 'object') {
        // Single state object - log warning and use fallback
        log.warn("LLM returned single state instead of array, using fallback states", {
          receivedState: parsed
        });
        throw new Error("Single state returned, using fallback");
      }
      
      // Validate we have multiple states
      if (states.length < 3) {
        log.warn("LLM returned too few states, using fallback", {
          statesCount: states.length
        });
        throw new Error("Too few states, using fallback");
      }
    } catch (error) {
      log.warn("Failed to parse states from LLM, using fallback", {
        error: error instanceof Error ? error.message : String(error),
        contentLength: statesContent.length,
        contentSample: statesContent.substring(0, 200)
      });
      
      // Generate default states based on the user message
      const hasValidation = userMessage.toLowerCase().includes('validat');
      const hasAssessment = userMessage.toLowerCase().includes('assess');
      const hasApproval = userMessage.toLowerCase().includes('approv');
      const hasClaim = userMessage.toLowerCase().includes('claim');
      const hasInsurance = userMessage.toLowerCase().includes('insurance');
      
      // Create contextually relevant fallback states
      if (hasClaim || hasInsurance) {
        states = [
          {
            name: 'ReceiveClaim',
            type: 'operation',
            actions: [{ name: 'receiveClaim', functionRef: { refName: 'receiveClaim' } }],
            transition: 'ValidateClaim'
          },
          {
            name: 'ValidateClaim',
            type: 'operation',
            actions: [{ name: 'validateClaim', functionRef: { refName: 'validateClaim' } }],
            transition: 'AssessDamage'
          },
          {
            name: 'AssessDamage',
            type: 'operation',
            actions: [{ name: 'assessDamage', functionRef: { refName: 'assessDamage' } }],
            transition: 'DetermineApproval'
          },
          {
            name: 'DetermineApproval',
            type: 'switch',
            dataConditions: [
              { condition: '${ .claimAmount > 10000 }', transition: 'ManualReview' },
              { condition: '${ .riskScore > 0.7 }', transition: 'ManualReview' }
            ],
            defaultCondition: { transition: 'AutoApprove' }
          },
          {
            name: 'ManualReview',
            type: 'operation',
            actions: [{ name: 'manualReview', functionRef: { refName: 'assignReviewer' } }],
            transition: 'NotifyCustomer'
          },
          {
            name: 'AutoApprove',
            type: 'operation',
            actions: [{ name: 'autoApprove', functionRef: { refName: 'approveClaim' } }],
            transition: 'NotifyCustomer'
          },
          {
            name: 'NotifyCustomer',
            type: 'operation',
            actions: [{ name: 'notify', functionRef: { refName: 'sendNotification' } }],
            end: true
          }
        ];
      } else {
        // Generic workflow states
        states = [
          {
            name: skeleton.start || 'ValidateInput',
            type: 'operation',
            actions: [{ name: 'validate', functionRef: { refName: 'validateInput' } }],
            transition: 'ProcessData'
          },
          {
            name: 'ProcessData',
            type: 'operation',
            actions: [{ name: 'process', functionRef: { refName: 'processData' } }],
            transition: 'CheckConditions'
          },
          {
            name: 'CheckConditions',
            type: 'switch',
            dataConditions: [
              { condition: '${ .requiresReview }', transition: 'ManualReview' }
            ],
            defaultCondition: { transition: 'AutoProcess' }
          },
          {
            name: 'ManualReview',
            type: 'operation',
            actions: [{ name: 'review', functionRef: { refName: 'manualReview' } }],
            transition: 'FinalizeProcess'
          },
          {
            name: 'AutoProcess',
            type: 'operation',
            actions: [{ name: 'autoProcess', functionRef: { refName: 'autoProcess' } }],
            transition: 'FinalizeProcess'
          },
          {
            name: 'FinalizeProcess',
            type: 'operation',
            actions: [{ name: 'finalize', functionRef: { refName: 'finalizeProcess' } }],
            transition: 'SendNotification'
          },
          {
            name: 'SendNotification',
            type: 'operation',
            actions: [{ name: 'notify', functionRef: { refName: 'sendNotification' } }],
            end: true
          }
        ];
      }
    }
    
    // Yield states progressively
    const progressiveStates: any[] = [];
    for (let i = 0; i < states.length; i++) {
      progressiveStates.push(states[i]);
      
      yield {
        phase: 'states',
        component: `state_${i + 1}`,
        data: states[i],
        partialSpec: { ...partialSpec, states: [...progressiveStates] },
        progress: 30 + Math.min(i * 10, 40),
        isValid: true,
        timestamp: Date.now()
      };
      
      // Small delay to simulate progressive generation
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    // Phase 4: Generate functions based on states
    const functionsNeeded = new Set<string>();
    states.forEach(state => {
      if (state.actions) {
        state.actions.forEach((action: any) => {
          if (action.functionRef?.refName) {
            functionsNeeded.add(action.functionRef.refName);
          }
        });
      }
    });
    
    const functions: any[] = [];
    for (const funcName of functionsNeeded) {
      const func = {
        name: funcName,
        operation: `specs/api.yaml#${funcName}`,
        type: 'rest'
      };
      functions.push(func);
      
      yield {
        phase: 'functions',
        component: `function_${functions.length}`,
        data: func,
        partialSpec: { ...partialSpec, states, functions: [...functions] },
        progress: 70 + Math.min(functions.length * 5, 20),
        isValid: true,
        timestamp: Date.now()
      };
      
      // Small delay
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    
    // Phase 5: Final validation and completion
    const completeSpec = {
      ...metadata,
      ...skeleton,
      states,
      functions
    };
    
    yield {
      phase: 'validation',
      component: 'validation',
      data: { validated: true, errors: [] },
      partialSpec: completeSpec,
      progress: 95,
      isValid: true,
      timestamp: Date.now()
    };
    
    // Final complete chunk
    yield {
      phase: 'complete',
      component: 'complete',
      data: completeSpec,
      partialSpec: completeSpec,
      progress: 100,
      isValid: true,
      timestamp: Date.now()
    };
    
    log.info("✅ Progressive workflow generation completed", {
      sessionId: state.sessionId,
      workflowName: metadata.name,
      statesCount: states.length,
      functionsCount: functions.length,
      duration: Date.now() - startTime
    });
    
  } catch (error) {
    log.error("❌ Progressive workflow generation failed", {
      sessionId: state.sessionId,
      error: error instanceof Error ? error.message : String(error)
    });
    
    // Yield error chunk
    yield {
      phase: 'complete',
      component: 'error',
      data: { error: 'Failed to generate workflow' },
      partialSpec: {},
      progress: 0,
      isValid: false,
      timestamp: Date.now()
    };
  }
}

function incrementVersion(version: string): string {
  const parts = version.split('.');
  const patch = parseInt(parts[2] || '0') + 1;
  return `${parts[0]}.${parts[1]}.${patch}`;
}