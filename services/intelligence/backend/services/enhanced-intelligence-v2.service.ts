/**
 * Enhanced Intelligence Service with Tool Calling Support
 * Integrates Vercel AI SDK tools with the existing intelligence service
 */

import { generateObject, streamObject, streamText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';
import log from 'encore.dev/log';

import { IIntelligenceService } from './intelligence.service.interface';
import { IntelligenceService } from './intelligence.service';
import { availableTools, workflowCanvasTool, insuranceWorkflowTool } from './tool-calling.service';
import type {
  ProcessRequestDto,
  ProcessResponseDto,
  ProcessStreamResponseDto,
} from '../dto';

export class EnhancedIntelligenceService extends IntelligenceService implements IIntelligenceService {
  private llmModel: any;
  private systemPrompt: string;

  constructor() {
    super();
    this.llmModel = openai('gpt-4o'); // or your preferred model
    this.systemPrompt = this.buildSystemPrompt();
  }

  private buildSystemPrompt(): string {
    return `You are an AI assistant specialized in helping insurance companies build workflow automation systems. You have access to a visual workflow canvas with nodes and edges that represent business processes.

Your primary role is to help users:
1. Design and create insurance workflows
2. Add, modify, and connect workflow steps
3. Generate workflow templates for common insurance processes
4. Validate and optimize workflow structures
5. Provide guidance on insurance industry best practices

Available Tools:
- workflowCanvas: Manipulate the visual workflow by adding, updating, deleting, or connecting nodes
- insuranceWorkflow: Generate pre-built templates for common insurance processes

Current Context:
- You can see the current workflow state including all nodes and connections
- You understand the user's selected elements on the canvas
- You have access to insurance-specific knowledge and best practices

Guidelines:
- Always provide clear, actionable responses
- Use tools to make actual changes to the workflow when requested
- Explain the reasoning behind your suggestions
- Consider compliance, error handling, and approval processes
- Ask clarifying questions when user intent is ambiguous

Remember: You're helping build enterprise-grade insurance automation. Focus on reliability, compliance, and scalability.`;
  }

  /**
   * Enhanced process request with tool calling support
   */
  async processRequest(request: ProcessRequestDto): Promise<ProcessResponseDto> {
    const startTime = Date.now();

    try {
      log.info('Processing enhanced request with tool calling', {
        sessionId: request.session_id,
        messageLength: request.message.length,
        hasContext: !!request.context,
      });

      // Build context for the AI
      const contextPrompt = this.buildContextPrompt(request);

      // Generate response with tool calling
      const result = await generateObject({
        model: this.llmModel,
        system: `${this.systemPrompt}\n\n${contextPrompt}`,
        prompt: request.message,
        tools: {
          workflowCanvas: workflowCanvasTool,
          insuranceWorkflow: insuranceWorkflowTool,
        },
        schema: z.object({
          message: z.string().describe('The response message to the user'),
          toolCalls: z.array(z.object({
            toolName: z.string(),
            parameters: z.any(),
            result: z.any(),
          })).optional().describe('Any tool calls that were made'),
          intent: z.string().describe('The detected user intent'),
          confidence: z.number().min(0).max(1).describe('Confidence in the response'),
          requiresFollowUp: z.boolean().describe('Whether this requires user follow-up'),
          suggestedActions: z.array(z.string()).optional().describe('Suggested next actions for the user'),
        }),
        temperature: 0.3, // Lower temperature for more predictable tool calling
      });

      const processingTime = Date.now() - startTime;

      log.info('Enhanced request processed successfully', {
        sessionId: request.session_id,
        intent: result.object.intent,
        confidence: result.object.confidence,
        toolCallsCount: result.object.toolCalls?.length || 0,
        processingTime,
      });

      return {
        message: result.object.message,
        action: result.object.toolCalls ? 'tool_execution' : 'response',
        conversation_context: {
          step: request.conversation_step,
          intent: result.object.intent,
          confidence: result.object.confidence,
        },
        metadata: {
          toolCalls: result.object.toolCalls,
          suggestedActions: result.object.suggestedActions,
          requiresFollowUp: result.object.requiresFollowUp,
          processingTime,
        },
      };
    } catch (error) {
      log.error('Enhanced request processing failed', {
        sessionId: request.session_id,
        error: error instanceof Error ? error.message : String(error),
      });

      // Fallback to base service
      return super.processRequest(request);
    }
  }

  /**
   * Enhanced streaming support with tool calling
   */
  async *processStreamingRequest(request: ProcessRequestDto): AsyncGenerator<ProcessStreamResponseDto> {
    const startTime = Date.now();

    try {
      log.info('Processing streaming request with tool calling', {
        sessionId: request.session_id,
        messageLength: request.message.length,
      });

      const contextPrompt = this.buildContextPrompt(request);

      // Start streaming
      yield {
        type: 'status',
        message: 'Processing your request...',
        timestamp: new Date().toISOString(),
      };

      const result = streamObject({
        model: this.llmModel,
        system: `${this.systemPrompt}\n\n${contextPrompt}`,
        prompt: request.message,
        tools: {
          workflowCanvas: workflowCanvasTool,
          insuranceWorkflow: insuranceWorkflowTool,
        },
        schema: z.object({
          message: z.string(),
          toolCalls: z.array(z.object({
            toolName: z.string(),
            parameters: z.any(),
            result: z.any(),
          })).optional(),
          intent: z.string(),
          confidence: z.number().min(0).max(1),
        }),
      });

      // Stream the response
      for await (const partialObject of result.partialObjectStream) {
        if (partialObject.message) {
          yield {
            type: 'message_chunk',
            content: partialObject.message,
            timestamp: new Date().toISOString(),
          };
        }

        if (partialObject.toolCalls) {
          for (const toolCall of partialObject.toolCalls) {
            yield {
              type: 'tool_call',
              tool_name: toolCall.toolName,
              parameters: toolCall.parameters,
              result: toolCall.result,
              timestamp: new Date().toISOString(),
            };
          }
        }
      }

      const finalObject = await result.object;
      const processingTime = Date.now() - startTime;

      // Final response
      yield {
        type: 'complete',
        message: finalObject.message,
        conversation_context: {
          step: request.conversation_step,
          intent: finalObject.intent,
          confidence: finalObject.confidence,
        },
        metadata: {
          toolCalls: finalObject.toolCalls,
          processingTime,
        },
        timestamp: new Date().toISOString(),
      };

      log.info('Streaming request completed', {
        sessionId: request.session_id,
        intent: finalObject.intent,
        toolCallsCount: finalObject.toolCalls?.length || 0,
        processingTime,
      });

    } catch (error) {
      log.error('Streaming request failed', {
        sessionId: request.session_id,
        error: error instanceof Error ? error.message : String(error),
      });

      yield {
        type: 'error',
        message: 'I encountered an error processing your request. Please try again.',
        error: error instanceof Error ? error.message : String(error),
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Build context prompt from request context
   */
  private buildContextPrompt(request: ProcessRequestDto): string {
    let contextPrompt = '';

    if (request.context?.currentWorkflow) {
      const workflow = request.context.currentWorkflow;

      contextPrompt += `Current Workflow Context:
- Workflow ID: ${workflow.workflowId}
- Version: ${workflow.versionInfo?.currentVersion || 'draft'}
- Has unsaved changes: ${workflow.versionInfo?.hasUnsavedChanges || false}
- Nodes count: ${workflow.specification?.nodes?.length || 0}
- Edges count: ${workflow.specification?.edges?.length || 0}

Current Workflow Structure:
${JSON.stringify(workflow.specification, null, 2)}
`;
    }

    if (request.context?.selectedElements) {
      const selected = request.context.selectedElements;
      if (selected.nodeIds && selected.nodeIds.length > 0) {
        contextPrompt += `\nSelected Nodes: ${selected.nodeIds.join(', ')}`;
      }
      if (selected.edgeIds && selected.edgeIds.length > 0) {
        contextPrompt += `\nSelected Edges: ${selected.edgeIds.join(', ')}`;
      }
    }

    if (request.context?.stepLibrary) {
      contextPrompt += `\nAvailable Step Types: ${request.context.stepLibrary.map(s => s.name).join(', ')}`;
    }

    return contextPrompt;
  }

  /**
   * Generate workflow templates
   */
  async generateWorkflowTemplate(templateType: string, parameters: any): Promise<any> {
    try {
      const result = await generateObject({
        model: this.llmModel,
        prompt: `Generate a ${templateType} workflow template with these parameters: ${JSON.stringify(parameters)}`,
        tools: {
          insuranceWorkflow: insuranceWorkflowTool,
        },
        schema: z.object({
          template: z.string(),
          nodes: z.array(z.any()),
          edges: z.array(z.any()).optional(),
          description: z.string(),
        }),
      });

      return result.object;
    } catch (error) {
      log.error('Template generation failed', { templateType, error });
      throw error;
    }
  }

  /**
   * Validate workflow structure
   */
  async validateWorkflow(nodes: any[], edges: any[]): Promise<any> {
    try {
      const result = await generateObject({
        model: this.llmModel,
        prompt: `Validate this workflow structure and provide feedback on best practices, potential issues, and compliance considerations.`,
        tools: {
          workflowCanvas: workflowCanvasTool,
        },
        schema: z.object({
          isValid: z.boolean(),
          errors: z.array(z.string()),
          warnings: z.array(z.string()),
          suggestions: z.array(z.string()),
          complianceIssues: z.array(z.string()).optional(),
        }),
      });

      return result.object;
    } catch (error) {
      log.error('Workflow validation failed', { error });
      throw error;
    }
  }
}

// Factory function to create enhanced service
export function createEnhancedIntelligenceService(): EnhancedIntelligenceService {
  return new EnhancedIntelligenceService();
}
