/**
 * WebSocket Routes for Browser Clients
 * Handles WebSocket connections with API key authentication from query params
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import {
  ProcessRequestDto,
  ProcessStreamChunkDto,
  // CurrentWorkflowStateDto
} from "../dto";
import { getAuthDataFromApiKey } from "@/api-key/api-key.service";
import {
  // handleError,
  validateRequired,
  validateString,
  validateSessionId,
  validateUserId,
  sanitizeInput,
  validateOrganizationId,
} from "../middleware/error.middleware";
import { SessionService } from "../services/session.service";
import { MetricsService, RequestMetric } from "../services/metrics.service";
import { getIntelligenceService } from "../services/intelligence.service";
import { shouldUseHybrid, getEnhancedServiceConfig } from "../config/hybrid.config";
import { getEnhancedIntelligenceService } from "../services/enhanced-intelligence.service";

// Initialize services
const sessionService = new SessionService();
const metricsService = new MetricsService();

// Get the intelligence service - use enhanced if hybrid is enabled
const intelligenceService = shouldUseHybrid()
  ? getEnhancedIntelligenceService(getEnhancedServiceConfig())
  : getIntelligenceService();

/**
 * Process a streaming request through WebSocket for browser clients
 * This endpoint accepts API key from query parameters since browsers
 * cannot set custom headers on WebSocket connections
 */
export const processWebSocketStream = api.streamOut<ProcessRequestDto, ProcessStreamChunkDto>(
  {
    path: "/intelligence/websocket/stream",
    auth: false, // Handle auth manually to support query params
  },
  async (request: ProcessRequestDto, stream): Promise<void> => {
    const startTime = Date.now();
    let error: string | undefined;
    let statusCode = 200;

    try {
      // Extract API key from query params (passed by the client)
      const apiKey = request.api_key;

      if (!apiKey) {
        throw new Error("API key required in query parameters");
      }

      // Validate API key and get auth data
      const authData = await getAuthDataFromApiKey({ apiKey });

      if (!authData) {
        throw new Error("Invalid API key");
      }

      log.info("WebSocket auth successful", {
        organizationId: authData.organizationId,
        userId: authData.userID,
      });

      // Validate required fields
      validateRequired(request.session_id, "session_id");
      validateRequired(request.organization_id, "organization_id");
      validateRequired(request.user_id, "user_id");
      validateRequired(request.message, "message");
      validateRequired(request.conversation_step, "conversation_step");

      // Validate and sanitize input
      const sessionId = validateSessionId(request.session_id);
      // const organizationId = validateOrganizationId(request.organization_id);
      const organizationId = validateOrganizationId(request.organization_id);
      const userId = validateUserId(request.user_id);
      const message = sanitizeInput(validateString(request.message, "message"));
      const conversationStep = validateString(request.conversation_step, "conversation_step");

      // Check organization access - ensure the API key has access to this organization
      if (authData.organizationId && authData.organizationId !== organizationId) {
        throw new Error("Access denied: organization mismatch");
      }

      // Get or create session
      let session = await sessionService.getSession(sessionId);
      if (!session) {
        session = await sessionService.createSession(
          sessionId,
          organizationId,
          userId,
          request.context || {}
        );
        log.info("Created new session for WebSocket streaming", { sessionId, organizationId, userId });
      } else {
        await sessionService.updateActivity(sessionId);
        log.debug("Updated session activity for WebSocket streaming", { sessionId });
      }

      // Enhanced logging for workflow context in WebSocket streaming
      const hasCurrentWorkflow = !!request.context?.currentWorkflow;
      const workflowInfo = hasCurrentWorkflow ? {
        workflowId: request.context?.currentWorkflow?.workflowId,
        currentVersion: request.context?.currentWorkflow?.versionInfo?.currentVersion,
        hasUnsavedChanges: request.context?.currentWorkflow?.versionInfo?.hasUnsavedChanges,
        specificationSize: JSON.stringify(request.context?.currentWorkflow?.specification || {}).length,
        isLocked: request.context?.currentWorkflow?.lockInfo?.isLocked,
      } : null;

      log.info("Processing WebSocket streaming intelligence request", {
        sessionId,
        organizationId,
        userId,
        conversationStep,
        messageLength: message.length,
        streaming: true,
        hasCurrentWorkflow,
        workflowInfo,
      });

      // Log the incoming workflow context for debugging
      if (request.context?.currentWorkflow) {
        log.info("📥 Received currentWorkflow in WebSocket request", {
          sessionId,
          workflowId: request.context.currentWorkflow.workflowId,
          workflowName: request.context.currentWorkflow.specification?.name,
          stateCount: request.context.currentWorkflow.specification?.states?.length || 0,
          currentVersion: request.context.currentWorkflow.versionInfo?.currentVersion,
          hasUnsavedChanges: request.context.currentWorkflow.versionInfo?.hasUnsavedChanges,
          conversationStep,
        });
      }

      // Create streaming request with proper session context
      const streamingRequest: ProcessRequestDto = {
        session_id: sessionId,
        organization_id: organizationId,
        user_id: userId,
        message,
        conversation_step: conversationStep,
        context: {
          ...session.context,
          ...request.context,
        },
        stream: true,
      };

      // Get streaming response from intelligence service
      const streamResponse = await intelligenceService.processStreamingRequest(streamingRequest);

      log.info("Started WebSocket streaming intelligence response", {
        sessionId,
        requestId: streamResponse.requestId,
      });

      // Stream the response chunks with revision tracking
      let finalChunk: any = null;
      for await (const chunk of streamResponse.stream) {
        await stream.send(chunk);

        if (chunk.finished) {
          finalChunk = chunk;
          log.info("WebSocket streaming workflow processing completed", {
            sessionId,
            requestId: streamResponse.requestId,
            hasWorkflowRevision: !!chunk.workflowRevision,
            workflowVersion: chunk.workflowRevision?.version,
            changesCount: chunk.workflowRevision?.changes?.length || 0,
            action: chunk.action,
          });
        }
      }

      // Update session with final context
      if (streamResponse) { // streamResponse.finalContext ?
        await sessionService.updateSession(sessionId, {
          context: {
            ...session.context,
            ...streamResponse, // streamResponse.finalContext ?
          },
        });
      }

      log.info("WebSocket streaming completed successfully", {
        sessionId,
        requestId: streamResponse.requestId,
        processingTime: Date.now() - startTime,
      });

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error processing WebSocket streaming request", {
        error,
        sessionId: request?.session_id,
        processingTime: Date.now() - startTime,
      });

      // Send error chunk
      const errorChunk: ProcessStreamChunkDto = {
        delta: '',
        finished: true,
        error: error,
        action: 'error',
        conversationContext: {
          step: 'error',
          intent: 'unknown',
          confidence: 0.1,
        },
      };

      try {
        await stream.send(errorChunk);
      } catch (sendError) {
        log.error("Failed to send error chunk", { sendError });
      }
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/websocket/stream",
        method: "WEBSOCKET",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        sessionId: request?.session_id,
        organizationId: request?.organization_id,
        userId: request?.user_id,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);
