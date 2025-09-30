/**
 * Process Routes
 * Main processing endpoint for intelligence requests
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import {
  ProcessRequestDto,
  ProcessResponseDto,
  ProcessStreamChunkDto,
  // CurrentWorkflowStateDto
} from "../dto";
// import { workflow } from "~encore/clients";
import { getAuthData } from "~encore/auth";
import {
  // handleError, 
  validateRequired,
  validateString,
  validateSessionId,
  validateOrganizationId,
  validateUserId,
  sanitizeInput,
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
 * Process a request through the LangGraph intelligence layer
 * This is the main entry point for meta-agent interactions
 */
export const processRequest = api(
  {
    method: "POST",
    path: "/intelligence/process",
    auth: true,
  },
  async (request: ProcessRequestDto): Promise<ProcessResponseDto> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Get authentication data from Encore
      const authData = getAuthData();
      if (!authData) {
        throw new Error("Authentication required");
      }

      // Log auth data for debugging
      log.debug("Auth data received", { authData });

      // Validate required fields
      validateRequired(request.session_id, "session_id");
      validateRequired(request.organization_id, "organization_id");
      validateRequired(request.user_id, "user_id");
      validateRequired(request.message, "message");
      validateRequired(request.conversation_step, "conversation_step");

      // Validate and sanitize input
      const sessionId = validateSessionId(request.session_id);
      const organizationId = validateOrganizationId(request.organization_id);
      const userId = validateUserId(request.user_id);
      const message = sanitizeInput(validateString(request.message, "message"));
      const conversationStep = validateString(request.conversation_step, "conversation_step");

      // Check organization access - ensure the API key has access to this organization
      if (authData.organizationId && authData.organizationId !== organizationId) {
        throw new Error("Access denied: organization mismatch");
      }

      // Enhanced logging for workflow context
      const hasCurrentWorkflow = !!request.context?.currentWorkflow;
      const workflowInfo = hasCurrentWorkflow ? {
        workflowId: request.context?.currentWorkflow?.workflowId,
        currentVersion: request.context?.currentWorkflow?.versionInfo?.currentVersion,
        hasUnsavedChanges: request.context?.currentWorkflow?.versionInfo?.hasUnsavedChanges,
        specificationSize: JSON.stringify(request.context?.currentWorkflow?.specification || {}).length,
      } : null;

      log.info("Processing intelligence request", {
        sessionId,
        organizationId,
        userId,
        conversationStep,
        messageLength: message.length,
        hasContext: !!request.context,
        hasCurrentWorkflow,
        workflowInfo,
      });

      // Get or create session
      let session = await sessionService.getSession(sessionId);
      if (!session) {
        session = await sessionService.createSession(
          sessionId,
          organizationId,
          userId,
          request.context || {}
        );
        log.info("Created new session", { sessionId, organizationId, userId });
      } else {
        // Update session activity
        await sessionService.updateActivity(sessionId);
        log.debug("Updated session activity", { sessionId });
      }

      // Process the request through the intelligence service
      const response = await intelligenceService.processRequest({
        session_id: sessionId,
        organization_id: organizationId,
        user_id: userId,
        message,
        conversation_step: conversationStep,
        context: {
          ...session.context,
          ...request.context,
        },
      });

      // Update session with new context if provided in response
      if (response.conversation_context) {
        await sessionService.updateSession(sessionId, {
          context: {
            ...session.context,
            conversation_step: response.conversation_context.step,
            last_intent: response.conversation_context.intent,
            confidence: response.conversation_context.confidence,
          },
        });
      }

      log.info("Intelligence request processed successfully", {
        sessionId,
        action: response.action,
        confidence: response.conversation_context.confidence,
        readyToDeploy: response.ready_to_deploy,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error processing intelligence request", {
        error,
        sessionId: request?.session_id,
        processingTime: Date.now() - startTime,
      });

      // Return graceful fallback response instead of throwing
      return {
        message: 'I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question or provide more specific details?',
        action: 'error',
        conversation_context: {
          step: 'error',
          intent: 'unknown',
          confidence: 0.1,
        },
        ready_to_deploy: false,
      };
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/process",
        method: "POST",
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

/**
 * Process a streaming request through the LangGraph intelligence layer
 * This endpoint uses WebSocket streaming for real-time responses
 */
export const processStreamingRequest = api.streamOut<ProcessRequestDto, ProcessStreamChunkDto>(
  {
    path: "/intelligence/process/stream",
    auth: true,
  },
  async (request: ProcessRequestDto, stream): Promise<void> => {
    const startTime = Date.now();
    let error: string | undefined;
    let statusCode = 200;

    try {
      // Get authentication data from Encore
      const authData = getAuthData();
      if (!authData) {
        throw new Error("Authentication required");
      }

      // Log auth data for debugging
      log.debug("Auth data received for streaming request", { authData });

      // Validate required fields
      validateRequired(request.session_id, "session_id");
      validateRequired(request.organization_id, "organization_id");
      validateRequired(request.user_id, "user_id");
      validateRequired(request.message, "message");
      validateRequired(request.conversation_step, "conversation_step");

      // Validate and sanitize input
      const sessionId = validateSessionId(request.session_id);
      const organizationId = validateOrganizationId(request.organization_id);
      const userId = validateUserId(request.user_id);
      const message = sanitizeInput(validateString(request.message, "message"));
      const conversationStep = validateString(request.conversation_step, "conversation_step");

      // Check organization access - ensure the API key has access to this organization
      if (authData.organizationId && authData.organizationId !== organizationId) {
        throw new Error("Access denied: organization mismatch");
      }

      // Get or create session (THIS WAS MISSING!)
      let session = await sessionService.getSession(sessionId);
      if (!session) {
        session = await sessionService.createSession(
          sessionId,
          organizationId,
          userId,
          request.context || {}
        );
        log.info("Created new session for streaming", { sessionId, organizationId, userId });
      } else {
        // Update session activity
        await sessionService.updateActivity(sessionId);
        log.debug("Updated session activity for streaming", { sessionId });
      }

      // Enhanced logging for workflow context in streaming
      const hasCurrentWorkflow = !!request.context?.currentWorkflow;
      const workflowInfo = hasCurrentWorkflow ? {
        workflowId: request.context?.currentWorkflow?.workflowId,
        currentVersion: request.context?.currentWorkflow?.versionInfo?.currentVersion,
        hasUnsavedChanges: request.context?.currentWorkflow?.versionInfo?.hasUnsavedChanges,
        specificationSize: JSON.stringify(request.context?.currentWorkflow?.specification || {}).length,
        isLocked: request.context?.currentWorkflow?.lockInfo?.isLocked,
      } : null;

      log.info("Processing streaming intelligence request", {
        sessionId,
        organizationId,
        userId,
        conversationStep,
        messageLength: message.length,
        hasContext: !!request.context || !!session.context,
        streaming: true,
        sessionMessageCount: session.message_count,
        hasCurrentWorkflow,
        workflowInfo,
      });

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

      log.info("Started streaming intelligence response", {
        sessionId,
        requestId: streamResponse.requestId,
      });

      // Stream response chunks to client with enhanced revision context
      let finalChunk: any = null;
      for await (const chunk of streamResponse.stream) {
        // Enhance chunk with workflow revision context if current workflow is provided
        const enhancedChunk: ProcessStreamChunkDto = {
          ...chunk,
          revisionContext: chunk.revisionContext || (request.context?.currentWorkflow ? {
            isRefinement: !!request.context?.currentWorkflow,
            baseWorkflowId: request.context?.currentWorkflow?.workflowId,
            baseVersion: request.context?.currentWorkflow?.versionInfo?.currentVersion,
            targetVersion: request.context?.currentWorkflow?.versionInfo ? request.context.currentWorkflow.versionInfo.currentVersion + 1 : 1,
            changeType: request.context?.refinementContext?.isIncremental ? 'refine' : 'regenerate',
            preservedElements: request.context?.refinementContext?.preserveElements, // TODO
            modifiedElements: chunk.workflowRevision?.changes || [],
          } : undefined),
        };

        await stream.send(enhancedChunk);

        // Log progress for debugging
        if (chunk.finished) {
          finalChunk = enhancedChunk;
          log.info("Streaming intelligence request completed", {
            sessionId,
            requestId: streamResponse.requestId,
            action: chunk.action,
            confidence: chunk.conversationContext?.confidence,
            readyToDeploy: chunk.readyToDeploy,
            processingTime: chunk.processingTime,
            hasWorkflowRevision: !!chunk.workflowRevision,
            workflowVersion: chunk.workflowRevision?.version,
            changesCount: chunk.workflowRevision?.changes?.length || 0,
            isRefinement: !!enhancedChunk.revisionContext?.isRefinement,
            baseWorkflowId: enhancedChunk.revisionContext?.baseWorkflowId,
            changeType: enhancedChunk.revisionContext?.changeType,
          });
        }
      }

      // Update session with new context if provided in response (THIS WAS ALSO MISSING!)
      if (finalChunk && finalChunk.conversation_context) {
        await sessionService.updateSession(sessionId, {
          context: {
            ...session.context,
            conversation_step: finalChunk.conversation_context.step,
            last_intent: finalChunk.conversation_context.intent,
            confidence: finalChunk.conversation_context.confidence,
            last_message: message,
            last_response: finalChunk.content,
          },
        });
        log.info("Updated session context after streaming", {
          sessionId,
          newStep: finalChunk.conversation_context.step,
          intent: finalChunk.conversation_context.intent
        });
      }

      // Close the stream
      await stream.close();

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error processing streaming intelligence request", {
        error,
        sessionId: request?.session_id,
        processingTime: Date.now() - startTime,
      });

      // Send error as final stream chunk
      try {
        const errorChunk: ProcessStreamChunkDto = {
          delta: '',
          content: 'I apologize, but I encountered an issue processing your request. Could you please try rephrasing your question or provide more specific details?',
          finished: true,
          action: 'error',
          conversationContext: {
            step: 'error',
            intent: 'unknown',
            confidence: 0.1,
          },
          readyToDeploy: false,
          finishReason: 'error',
          processingTime: Date.now() - startTime,
        };

        await stream.send(errorChunk);
        await stream.close();
      } catch (streamError) {
        log.error("Failed to send error through stream", { streamError });
      }
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/process/stream",
        method: "POST",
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
