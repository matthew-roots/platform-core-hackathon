# PROMPT 02_01: Create AI Service Core with Vercel AI SDK

**Agent**: api
**Phase**: 2 - Backend Implementation
**Priority**: High

## Objective
Create the core agent invocation function and tool definitions for a workflow automation agent using Vercel AI SDK v5 with Encore.ts streaming.

## Context
The agent helps users build, modify, and understand automated workflows. It uses:
- Vercel AI SDK v5's `streamText` function
- OpenAI GPT-4o model
- Encore.ts streaming API (`api.streamInOut`) for bidirectional communication
- Generic workflow manipulation tools

## Instructions

### 1. Create Agent Core Logic with Streaming

Create the main agent invocation function that uses Vercel AI SDK and Encore streaming:

```typescript
// services/intelligence/agents/workflow-agent.ts
import { streamText } from 'ai';
import { openai } from '@ai-sdk/openai';
import type { StreamInOut } from '~encore/types';

// Message types for bidirectional streaming
interface UIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface InMessage {
  type: 'chat_message';
  payload: {
    messages: UIMessage[];
  };
}

interface OutMessage {
  type: 'ai_stream_part';
  payload: any; // Vercel AI SDK stream parts (text, tool calls, etc.)
}

// Convert UI messages to model messages
function convertToModelMessages(messages: UIMessage[]) {
  return messages.map(msg => ({
    role: msg.role,
    content: msg.content
  }));
}

// Generic workflow tools for automation
const workflowTools = {
  createWorkflowStep: {
    description: 'Add a new step to the workflow',
    parameters: {
      type: 'object',
      properties: {
        stepType: {
          type: 'string',
          enum: ['input', 'process', 'decision', 'action', 'output', 'notification'],
          description: 'Type of workflow step'
        },
        name: {
          type: 'string',
          description: 'Name of the step'
        },
        configuration: {
          type: 'object',
          description: 'Step-specific configuration'
        }
      },
      required: ['stepType', 'name']
    },
    execute: async ({ stepType, name, configuration }) => {
      // Implementation would interact with your workflow canvas
      return {
        stepId: `step_${Date.now()}`,
        message: `Added ${stepType} step: ${name}`
      };
    }
  },
  
  modifyWorkflowStep: {
    description: 'Modify an existing workflow step',
    parameters: {
      type: 'object',
      properties: {
        stepId: {
          type: 'string',
          description: 'ID of the step to modify'
        },
        changes: {
          type: 'object',
          description: 'Changes to apply to the step'
        }
      },
      required: ['stepId', 'changes']
    },
    execute: async ({ stepId, changes }) => {
      // Implementation would update the workflow canvas
      return {
        stepId,
        message: `Modified step ${stepId}`
      };
    }
  },
  
  connectSteps: {
    description: 'Connect two workflow steps',
    parameters: {
      type: 'object',
      properties: {
        fromStepId: {
          type: 'string',
          description: 'Source step ID'
        },
        toStepId: {
          type: 'string',
          description: 'Target step ID'
        },
        condition: {
          type: 'object',
          description: 'Optional condition for the connection',
          properties: {
            type: {
              type: 'string',
              enum: ['always', 'onSuccess', 'onFailure', 'conditional']
            },
            expression: {
              type: 'string',
              description: 'Condition expression if type is conditional'
            }
          }
        }
      },
      required: ['fromStepId', 'toStepId']
    },
    execute: async ({ fromStepId, toStepId, condition }) => {
      // Implementation would update the workflow connections
      return {
        connectionId: `conn_${Date.now()}`,
        message: `Connected ${fromStepId} to ${toStepId}`
      };
    }
  },
  
  getStepsLibrary: {
    description: 'Get available workflow steps from the library',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Filter by category',
          enum: ['all', 'data', 'processing', 'integration', 'notification', 'control']
        }
      }
    },
    execute: async ({ category = 'all' }) => {
      // Would fetch from your steps library API
      return {
        steps: [
          { id: 'data_input', name: 'Data Input Form', category: 'data' },
          { id: 'validation', name: 'Data Validation', category: 'processing' },
          { id: 'transformation', name: 'Data Transformation', category: 'processing' },
          // ... more steps
        ]
      };
    }
  },
  
  runWorkflow: {
    description: 'Execute the current workflow',
    parameters: {
      type: 'object',
      properties: {
        testData: {
          type: 'object',
          description: 'Optional test data for the workflow'
        }
      }
    },
    execute: async ({ testData }) => {
      // Would trigger workflow execution via your API
      return {
        executionId: `exec_${Date.now()}`,
        message: 'Workflow execution started'
      };
    }
  }
};

// Core agent invocation function that streams AI responses
async function invokeAgent(
  messages: UIMessage[],
  stream: StreamInOut<InMessage, OutMessage>
) {
  try {
    const result = streamText({
      model: openai('gpt-4o'),
      system: `You are an expert AI assistant for a workflow automation platform.
Your goal is to help users build, modify, and understand their automated workflows.
Be concise and clear. When you use a tool, confirm the action was taken.
The user can see the workflow being built on their screen in real-time.

Key capabilities:
- Create and modify workflow steps for various processes
- Connect steps with appropriate conditions
- Suggest optimizations based on best practices
- Explain workflow logic and dependencies
- Help debug and test workflows

Always consider:
- Data validation and integrity
- Error handling and edge cases
- Performance and efficiency
- Scalability and maintainability`,
      messages: convertToModelMessages(messages),
      tools: workflowTools,
      temperature: 0.7,
      maxTokens: 2000
    });

    // Stream each part from Vercel AI SDK to the client via Encore
    for await (const part of result.fullStream) {
      stream.send({
        type: 'ai_stream_part',
        payload: part,
      });
    }
  } catch (error) {
    console.error("Error invoking agent:", error);
    // Send error to client through the stream
    stream.send({
      type: 'ai_stream_part',
      payload: {
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      }
    });
  }
}
```

### 2. Export the Agent Function

Export the function for use in your streaming endpoint:

```typescript
export { invokeAgent, workflowTools, type UIMessage, type InMessage, type OutMessage };
```


## Success Criteria
- [ ] Agent invocation function works with Vercel AI SDK
- [ ] System prompt properly guides workflow creation
- [ ] Tools are callable and return expected responses
- [ ] Streaming works correctly with Encore.ts
- [ ] Message conversion handles all message types

## Testing
```typescript
// Test the agent with sample messages
const testMessages: UIMessage[] = [
  { role: 'user', content: 'Create a data processing workflow' }
];

// Mock stream for testing
const mockStream = {
  send: (message: OutMessage) => {
    console.log('Stream message:', message);
  }
};

await invokeAgent(testMessages, mockStream as any);
```

## Notes
- System prompt focuses on general workflow automation
- Tools interact with the workflow canvas in real-time
- All tool executions should be confirmed to the user
- Consider performance and error handling in all workflows