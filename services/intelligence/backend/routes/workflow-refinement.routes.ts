/**
 * Workflow Refinement Routes
 * Endpoints for retrieving and managing workflow refinement state
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { CurrentWorkflowStateDto, ProcessRequestDto, ProcessStreamChunkDto } from "../dto";
import type { WorkflowStreamingRequestDto } from "../dto/workflow-streaming.dto";
import { workflow } from "~encore/clients";
import { getAuthData } from "~encore/auth";
import {
  validateRequired,
  validateString,
  validateOrganizationId,
  validateSessionId,
  validateUserId,
  sanitizeInput,
} from "../middleware/error.middleware";
import { MetricsService, RequestMetric } from "../services/metrics.service";
import { SessionService } from "../services/session.service";
import { getIntelligenceService } from "../services/intelligence.service";

// Initialize services
const metricsService = new MetricsService();
const sessionService = new SessionService();
const intelligenceService = getIntelligenceService();

/**
 * Retrieve workflow with revision history for refinement
 * This endpoint fetches the current workflow state with all revision information
 * needed for the LLM to perform incremental updates
 */
export const getWorkflowForRefinement = api(
  {
    method: "GET",
    path: "/intelligence/workflow/:workflowId/refinement",
    auth: true,
  },
  async (params: { workflowId: string; organizationId: string }): Promise<CurrentWorkflowStateDto> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Get authentication data from Encore
      const authData = getAuthData();
      if (!authData) {
        throw new Error("Authentication required");
      }

      // Validate required fields
      validateRequired(params.workflowId, "workflowId");
      validateRequired(params.organizationId, "organizationId");

      // Validate and sanitize input
      const workflowId = validateString(params.workflowId, "workflowId");
      const organizationId = validateOrganizationId(params.organizationId);

      // Check organization access
      if (authData.organizationId && authData.organizationId !== organizationId) {
        throw new Error("Access denied: organization mismatch");
      }

      log.info("Retrieving workflow for refinement", {
        workflowId,
        organizationId,
        userId: authData.userID,
      });

      // Get workflow from workflow service
      const workflowResponse = await workflow.getWorkflowById({ // TODO
        workflowId,
        organizationId,
      });

      if (!workflowResponse.data) {
        throw new Error("Workflow not found");
      }

      const workflowData = workflowResponse.data;

      // Construct CurrentWorkflowStateDto with revision information
      const currentWorkflowState: CurrentWorkflowStateDto = {
        workflowId: workflowData.id,
        specification: workflowData.specification,
        versionInfo: {
          currentVersion: workflowData.metadata.version,
          totalVersions: workflowData.metadata.version, // Simplified - could be enhanced with actual count
          hasUnsavedChanges: false, // From database, this would be true if there are uncommitted changes
          lastModifiedAt: workflowData.metadata.updatedAt,
          workflowId: workflowData.id,
          // revisionHistory would come from actual revision history if available
        },
        lockInfo: {
          isLocked: false, // Would come from actual lock table
          canModify: true,
        },
        metadata: {
          name: workflowData.name,
          description: workflowData.description,
          organizationId: workflowData.metadata.organizationId,
          projectId: workflowData.metadata.projectId,
          ownerId: workflowData.metadata.ownerId,
          status: workflowData.metadata.status,
          createdAt: workflowData.metadata.createdAt,
          updatedAt: workflowData.metadata.updatedAt,
          createdBy: workflowData.metadata.createdBy,
          updatedBy: workflowData.metadata.updatedBy,
        },
      };

      log.info("Workflow retrieved for refinement successfully", {
        workflowId,
        version: workflowData.metadata.version,
        processingTime: Date.now() - startTime,
      });

      return currentWorkflowState;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error retrieving workflow for refinement", {
        workflowId: params?.workflowId,
        error,
        processingTime: Date.now() - startTime,
      });

      throw err;
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/workflow/:workflowId/refinement",
        method: "GET",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        organizationId: params?.organizationId,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Start a workflow refinement session with streaming
 * This endpoint initiates a refinement session that streams updates
 * while preserving the existing workflow structure
 */
export const startWorkflowRefinement = api.streamOut<WorkflowStreamingRequestDto, ProcessStreamChunkDto>(
  {
    path: "/intelligence/workflow/refinement/stream",
    auth: true,
  },
  async (request, stream): Promise<void> => {
    const startTime = Date.now();
    let error: string | undefined;
    let statusCode = 200;

    try {
      // Get authentication data from Encore
      const authData = getAuthData();
      if (!authData) {
        throw new Error("Authentication required");
      }

      // Validate required fields
      validateRequired(request.sessionId, "sessionId");
      validateRequired(request.organizationId, "organizationId");
      validateRequired(request.userId, "userId");
      validateRequired(request.message, "message");
      validateRequired(request.conversationStep, "conversationStep");

      // Validate and sanitize input
      const sessionId = validateSessionId(request.sessionId);
      const organizationId = validateOrganizationId(request.organizationId);
      const userId = validateUserId(request.userId);
      const message = sanitizeInput(validateString(request.message, "message"));
      const conversationStep = validateString(request.conversationStep, "conversationStep");

      // Check organization access
      if (authData.organizationId && authData.organizationId !== organizationId) {
        throw new Error("Access denied: organization mismatch");
      }

      log.info("Starting workflow refinement session", {
        sessionId,
        organizationId,
        userId,
        workflowId: request.currentWorkflow?.workflowId,
        currentVersion: request.currentWorkflow?.versionInfo?.currentVersion,
        messageLength: message.length,
        isIncremental: request.refinementContext?.isIncremental,
        preserveElements: request.refinementContext?.preserveElements?.length || 0,
      });

      // Get or create session
      let session = await sessionService.getSession(sessionId);
      if (!session) {
        session = await sessionService.createSession(
          sessionId,
          organizationId,
          userId,
          { currentWorkflow: request.currentWorkflow }
        );
        log.info("Created new session for workflow refinement", { sessionId, organizationId, userId });
      } else {
        // Update session activity
        await sessionService.updateActivity(sessionId);
        log.debug("Updated session activity for workflow refinement", { sessionId });
      }

      // Send initial status
      await stream.send({
        type: 'refinement_started',
        workflowId: request.currentWorkflow?.workflowId,
        currentVersion: request.currentWorkflow?.versionInfo.currentVersion,
        preserveElements: request.refinementContext?.preserveElements || [],
        timestamp: Date.now(),
      });

      // TODO: Integrate with LangGraph workflow refinement system
      // This would use the intelligence service to stream refinement updates

      // Send completion
      await stream.send({
        type: 'refinement_complete',
        workflowId: request.currentWorkflow?.workflowId,
        newVersion: ((request.currentWorkflow?.versionInfo.currentVersion ?? 0) + 1),
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
      });

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error in workflow refinement session", {
        workflowId: request.currentWorkflow?.workflowId,
        error,
        processingTime: Date.now() - startTime,
      });

      // Send error through stream
      try {
        await stream.send({
          type: 'error',
          error: error,
          timestamp: Date.now(),
        });
      } catch (sendError) {
        log.error("Failed to send error through refinement stream", { sendError });
      }
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/workflow/:workflowId/refinement/stream",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        organizationId: request?.organizationId,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);
