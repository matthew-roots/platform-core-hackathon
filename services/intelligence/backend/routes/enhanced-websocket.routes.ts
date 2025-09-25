/**
 * Enhanced WebSocket Route with Tool Calling Support
 * Updates existing WebSocket route to support AI tool calling
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { generateText } from 'ai';
import { createAzure } from '@ai-sdk/azure';
import {
  ProcessRequestDto,
  ProcessStreamChunkDto,
} from "../dto";
import { getAuthDataFromApiKey } from "@/api-key/api-key.service";
import {
  validateRequired,
  validateString,
  validateSessionId,
  validateUserId,
  sanitizeInput,
  validateOrganizationId,
} from "../middleware/error.middleware";
import { SessionService } from "../services/session.service";
import { MetricsService } from "../services/metrics.service";
import { getLLMConfig } from "../config/llm.config";

// Initialize services
const sessionService = new SessionService();
const metricsService = new MetricsService();

// Get Azure OpenAI model with proper configuration
function getOpenAIModel() {
  const llmConfig = getLLMConfig();

  if (!llmConfig.openai.apiKey) {
    throw new Error('OpenAI API key is required but not configured');
  }

  // Use the deployment name from config, fallback to gpt-4.1
  const deploymentName = llmConfig.openai.deploymentName || 'gpt-4.1';

  // Extract resource name from endpoint URL
  const endpoint = llmConfig.openai.endpoint || 'https://rooduscoai.openai.azure.com/';
  const resourceName = endpoint.match(/https:\/\/([^.]+)\.openai\.azure\.com/)?.[1] || 'rooduscoai';

  // Create Azure OpenAI provider with proper configuration
  const azureProvider = createAzure({
    apiKey: llmConfig.openai.azureOpenaiApiKey || llmConfig.openai.apiKey,
    // baseURL: llmConfig.openai.endpoin
    apiVersion: "2025-01-01-preview", // llmConfig.openai.apiVersion || "2024-12-01-preview",
    useDeploymentBasedUrls: true,
    resourceName: "rooduscoai"
  });
  const provider = azureProvider(deploymentName);
  log.info("AZURE OPENAI PROVIDER", {
    apiKey: (llmConfig.openai.azureOpenaiApiKey || llmConfig.openai.apiKey)?.substring(0, 8) + "...",
    baseURL: llmConfig.openai.endpoint,
    apiVersion: llmConfig.openai.apiVersion,
    deploymentName: deploymentName,
    provider: provider.provider,
    modelId: provider.modelId,
  });
  return provider;
}

// Enhanced WebSocket endpoint with tool calling
export const processEnhancedWebSocketStream = api.streamOut<ProcessRequestDto, ProcessStreamChunkDto>(
  {
    path: "/intelligence/websocket/enhanced-stream",
    auth: false, // Handle auth manually
  },
  async (request: ProcessRequestDto, stream): Promise<void> => {
    const startTime = Date.now();
    let error: string | undefined;

    try {
      // Validate API key from query parameters
      const apiKey = request.api_key || (request as any).query?.api_key;
      if (!apiKey) {
        throw new Error("API key is required in query parameters for WebSocket connections");
      }

      const authData = await getAuthDataFromApiKey({ apiKey });
      if (!authData) {
        throw new Error("Invalid API key");
      }

      // Validate request
      validateRequired(request.session_id, "session_id");
      validateRequired(request.organization_id, "organization_id");
      validateRequired(request.user_id, "user_id");
      validateRequired(request.message, "message");

      const sessionId = validateSessionId(request.session_id);
      const organizationId = validateOrganizationId(request.organization_id);
      const userId = validateUserId(request.user_id);
      const message = sanitizeInput(validateString(request.message, "message"));

      // Check organization access (AuthData has organizationId)
      if (authData.organizationId && authData.organizationId !== organizationId) {
        throw new Error("Access denied: organization mismatch");
      }

      log.info("Processing enhanced WebSocket request", {
        sessionId,
        organizationId,
        userId,
        messageLength: message.length,
        hasContext: !!request.context,
      });

      // Send initial status
      await stream.send({
        type: 'status',
        content: 'Processing your request...',
        metadata: { startTime },
      });

      // Build context for AI
      const contextPrompt = buildContextPrompt(request);
      log.info("CONTEXT PROMPT")
      const systemPrompt = buildSystemPrompt();
      log.info("SYSTEM PROMPT")
      // Check if message indicates tool usage
      const shouldUseTool = await shouldUseToolCalling(message, request.context);
      log.info("Decision made", { shouldUseTool, message });

      if (shouldUseTool) {
        // Process with tool calling
        log.info("Taking tool calling path");
        await processWithToolCalling(message, contextPrompt, systemPrompt, stream, request);
      } else {
        log.info("Taking regular chat path");
        // Process as regular chat
        await processRegularChat(message, contextPrompt, systemPrompt, stream);
      }

      // Record metrics
      const processingTime = Date.now() - startTime;
      await metricsService.recordRequest({
        endpoint: '/intelligence/websocket/enhanced-stream',
        method: 'POST',
        statusCode: 200,
        processingTime,
        timestamp: Date.now(),
        sessionId,
        organizationId,
        userId,
      });

      log.info("Enhanced WebSocket request completed", {
        sessionId,
        processingTime,
      });

    } catch (err) {
      error = err instanceof Error ? err.message : String(err);

      log.error("Enhanced WebSocket request failed", {
        sessionId: request.session_id,
        error,
        errorMessage: error.toString(),
      });

      await stream.send({
        type: 'error',
        content: 'I encountered an error processing your request. Please try again.',
        metadata: { error },
      });
    }
  }
);

// Build system prompt for the AI
function buildSystemPrompt(): string {
  return `You are an AI assistant specialized in helping insurance companies build workflow automation systems. You have access to a visual workflow canvas with nodes and edges.

You can help users by:
1. Adding workflow nodes (input, output, transform, condition, http, approval, notification, ocr, extraction)
2. Connecting workflow steps
3. Modifying existing workflows
4. Generating complete workflow templates
5. Validating workflow structures

When users ask to modify the workflow, respond with specific tool calls in JSON format:

For adding a node:
{
  "action": "tool_call",
  "tool": "workflowCanvas",
  "parameters": {
    "action": "addNode",
    "type": "node_type",
    "position": {"x": 100, "y": 100},
    "data": {"label": "Node Label", "config": {}}
  }
}

For connecting nodes:
{
  "action": "tool_call", 
  "tool": "workflowCanvas",
  "parameters": {
    "action": "connectNodes",
    "sourceId": "source_node_id",
    "targetId": "target_node_id"
  }
}

Always explain what you're doing and why it benefits the insurance workflow.`;
}

// Build context from request
function buildContextPrompt(request: ProcessRequestDto): string {
  let contextPrompt = '';

  if (request.context?.currentWorkflow) {
    const workflow = request.context.currentWorkflow;
    contextPrompt += `Current Workflow Context:
- Workflow ID: ${workflow.workflowId}
- Nodes: ${JSON.stringify(workflow.specification?.nodes || [], null, 2)}
- Edges: ${JSON.stringify(workflow.specification?.edges || [], null, 2)}
`;
  }

  return contextPrompt;
}

// Determine if we should use tool calling
async function shouldUseToolCalling(message: string, context: any): Promise<boolean> {
  // Simple heuristics - in production you might use a classifier
  const toolIndicators = [
    'add', 'create', 'insert', 'new',
    'connect', 'link', 'join',
    'delete', 'remove', 'clear',
    'update', 'modify', 'change',
    'generate workflow', 'build workflow',
    'node', 'step', 'component'
  ];

  const lowerMessage = message.toLowerCase();
  return toolIndicators.some(indicator => lowerMessage.includes(indicator));
}

// Process with tool calling
async function processWithToolCalling(
  message: string,
  contextPrompt: string,
  systemPrompt: string,
  stream: any,
  request: ProcessRequestDto
) {
  try {
    // Send thinking status
    await stream.send({
      type: 'status',
      content: 'Analyzing your request for workflow modifications...',
      metadata: { step: 'analyzing' },
    });

    // Use AI to determine what tool to call
    const toolDecision = await generateText({
      model: getOpenAIModel(),
      system: `${systemPrompt}\n\n${contextPrompt}

Based on the user's message, determine what workflow action to take. Respond with a JSON object containing:
- action: the action type
- reasoning: why this action was chosen
- toolCall: the specific tool call parameters

If no tool is needed, set action to "response" and provide a helpful message.`,
      prompt: message,
      temperature: 0.3,
    });

    let toolResponse;
    try {
      toolResponse = JSON.parse(toolDecision.text);
    } catch {
      // Fallback to regular response if JSON parsing fails
      await stream.send({
        type: 'message',
        content: toolDecision.text,
        metadata: { type: 'ai_response' },
      });
      return;
    }

    if (toolResponse.action === 'tool_call') {
      // Send tool call notification
      await stream.send({
        type: 'tool_call',
        content: `Executing: ${toolResponse.toolCall.action}`,
        metadata: {
          tool: toolResponse.toolCall.tool || 'workflowCanvas',
          action: toolResponse.toolCall.action,
          parameters: toolResponse.toolCall.parameters,
        },
      });

      // Execute the tool call
      const toolResult = await executeToolCall(toolResponse.toolCall);

      // Send tool result
      await stream.send({
        type: 'tool_result',
        content: toolResult.message || 'Tool executed successfully',
        metadata: {
          success: toolResult.success,
          data: toolResult.data,
          action: toolResponse.toolCall.action,
        },
      });

      // Generate follow-up response
      const followUpResponse = await generateText({
        model: getOpenAIModel(),
        system: systemPrompt,
        prompt: `The user requested: "${message}"
        
I executed a ${toolResponse.toolCall.action} action with result: ${JSON.stringify(toolResult)}

Provide a friendly confirmation message explaining what was done and any next steps.`,
        temperature: 0.7,
      });

      await stream.send({
        type: 'message',
        content: followUpResponse.text,
        finished: true,
        metadata: { type: 'ai_response', hasToolCall: true },
      });

    } else {
      // Regular response
      await stream.send({
        type: 'message',
        content: toolResponse.reasoning || toolDecision.text,
        finished: true,
        metadata: { type: 'ai_response' },
      });
    }

  } catch (error) {
    log.error('Tool calling failed', { error });
    await stream.send({
      type: 'error',
      content: 'I encountered an error while trying to modify the workflow. Let me provide a regular response instead.',
      metadata: { error: error instanceof Error ? error.message : String(error) },
    });

    // Fallback to regular chat
    await processRegularChat(message, contextPrompt, systemPrompt, stream);
  }
}

// Process regular chat without tools
async function processRegularChat(
  message: string,
  contextPrompt: string,
  systemPrompt: string,
  stream: any
) {
  log.info("Starting processRegularChat", { messageLength: message.length });

  try {
    const response = await generateText({
      model: getOpenAIModel(),
      system: `${systemPrompt}\n\n${contextPrompt}`,
      prompt: message,
      temperature: 0.7,
    });

    log.info("Generated AI response", { responseLength: response.text.length });

    await stream.send({
      type: 'message',
      content: response.text,
      finished: true,
      metadata: { type: 'ai_response' },
    });

    log.info("Sent AI response to stream");
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    log.error("Error in processRegularChat", { error: errorMessage });
    throw error;
  }
}

// Execute tool calls
async function executeToolCall(toolCall: any): Promise<any> {
  try {
    const { action, parameters } = toolCall;

    // Simulate tool execution - in practice this would call your tool service
    switch (action) {
      case 'addNode':
        return {
          success: true,
          data: {
            nodeId: `${parameters.type}_${Date.now()}`,
            type: parameters.type,
            position: parameters.position || { x: 100, y: 100 },
            data: parameters.data || { label: parameters.type },
          },
          message: `Added ${parameters.type} node to the workflow`,
        };

      case 'connectNodes':
        return {
          success: true,
          data: {
            edgeId: `edge-${parameters.sourceId}-${parameters.targetId}`,
            source: parameters.sourceId,
            target: parameters.targetId,
          },
          message: `Connected nodes in the workflow`,
        };

      case 'updateNode':
        return {
          success: true,
          data: {
            nodeId: parameters.nodeId,
            updates: parameters.data,
          },
          message: `Updated node ${parameters.nodeId}`,
        };

      default:
        return {
          success: false,
          error: `Unknown action: ${action}`,
          message: `I don't know how to perform the action: ${action}`,
        };
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      message: 'Failed to execute the requested action',
    };
  }
}
