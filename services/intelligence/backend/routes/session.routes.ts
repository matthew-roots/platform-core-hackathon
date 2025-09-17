/**
 * Session Routes
 * Session management and state handling endpoints
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { SessionInfoResponseDto } from "../dto";
import { requireAuth, validateSessionOwnership } from "../middleware/auth.middleware";
import { 
  handleError, 
  validateRequired, 
  validateSessionId,
} from "../middleware/error.middleware";
import { SessionService } from "../services/session.service";
import { MetricsService, RequestMetric } from "../services/metrics.service";

// Initialize services
const sessionService = new SessionService();
const metricsService = new MetricsService();

/**
 * Get session information
 * Returns current state and metadata for a session
 */
export const getSessionInfo = api(
  {
    method: "GET",
    path: "/intelligence/session/:sessionId",
    auth: true,
  },
  async ({ sessionId }: { sessionId: string }): Promise<SessionInfoResponseDto> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();
      
      // Validate session ID
      const validatedSessionId = validateSessionId(sessionId);

      log.info("Getting session info", {
        userId: authContext.userId,
        tenantId: authContext.tenantId,
        sessionId: validatedSessionId,
      });

      // Get session from store
      const session = await sessionService.getSession(validatedSessionId);
      
      if (!session) {
        log.warn("Session not found", { sessionId: validatedSessionId });
        throw new Error("Session not found");
      }

      // Validate ownership
      validateSessionOwnership(authContext, session.user_id, session.tenant_id);

      const response: SessionInfoResponseDto = {
        session_id: session.session_id,
        created_at: session.created_at,
        last_activity: session.last_activity,
        context: session.context,
        message_count: session.message_count,
        status: session.status,
      };

      log.info("Session info retrieved", {
        userId: authContext.userId,
        sessionId: validatedSessionId,
        status: session.status,
        messageCount: session.message_count,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Error getting session info", {
        error,
        sessionId,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/session/:sessionId",
        sessionId,
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/session/:sessionId",
        method: "GET",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        sessionId,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Clear session state
 * Removes all session data and history
 */
export const clearSession = api(
  {
    method: "DELETE",
    path: "/intelligence/session/:sessionId",
    auth: true,
  },
  async ({ sessionId }: { sessionId: string }): Promise<{ success: boolean; message: string }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();
      
      // Validate session ID
      const validatedSessionId = validateSessionId(sessionId);

      log.info("Clearing session", {
        userId: authContext.userId,
        tenantId: authContext.tenantId,
        sessionId: validatedSessionId,
      });

      // Get session first to validate ownership
      const session = await sessionService.getSession(validatedSessionId);
      
      if (session) {
        // Validate ownership
        validateSessionOwnership(authContext, session.user_id, session.tenant_id);
        
        // Delete the session
        await sessionService.deleteSession(validatedSessionId);
        
        log.info("Session cleared successfully", {
          userId: authContext.userId,
          sessionId: validatedSessionId,
          processingTime: Date.now() - startTime,
        });
      } else {
        log.info("Session not found (already cleared)", {
          sessionId: validatedSessionId,
        });
      }

      return {
        success: true,
        message: "Session cleared successfully",
      };

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Error clearing session", {
        error,
        sessionId,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/session/:sessionId",
        sessionId,
        action: "clear",
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/session/:sessionId",
        method: "DELETE",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        sessionId,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Update session context
 * Allows updating session metadata and context
 */
export const updateSessionContext = api(
  {
    method: "PATCH",
    path: "/intelligence/session/:sessionId",
    auth: true,
  },
  async (request: {
    sessionId: string;
    context?: Record<string, any>;
    metadata?: Record<string, any>;
  }): Promise<SessionInfoResponseDto> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();
      
      // Validate session ID
      const validatedSessionId = validateSessionId(request.sessionId);

      log.info("Updating session context", {
        userId: authContext.userId,
        tenantId: authContext.tenantId,
        sessionId: validatedSessionId,
        hasContext: !!request.context,
        hasMetadata: !!request.metadata,
      });

      // Get session first to validate ownership
      const session = await sessionService.getSession(validatedSessionId);
      
      if (!session) {
        log.warn("Session not found for update", { sessionId: validatedSessionId });
        throw new Error("Session not found");
      }

      // Validate ownership
      validateSessionOwnership(authContext, session.user_id, session.tenant_id);

      // Prepare updates
      const updates: any = {};
      
      if (request.context) {
        updates.context = {
          ...session.context,
          ...request.context,
        };
      }

      // Update session
      const updatedSession = await sessionService.updateSession(validatedSessionId, updates);
      
      if (!updatedSession) {
        throw new Error("Failed to update session");
      }

      const response: SessionInfoResponseDto = {
        session_id: updatedSession.session_id,
        created_at: updatedSession.created_at,
        last_activity: updatedSession.last_activity,
        context: updatedSession.context,
        message_count: updatedSession.message_count,
        status: updatedSession.status,
      };

      log.info("Session context updated", {
        userId: authContext.userId,
        sessionId: validatedSessionId,
        contextKeys: Object.keys(updatedSession.context),
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Error updating session context", {
        error,
        sessionId: request?.sessionId,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/session/:sessionId",
        sessionId: request?.sessionId,
        action: "update",
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/session/:sessionId",
        method: "PATCH",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        sessionId: request?.sessionId,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * List active sessions for the current user
 * Returns a list of all active sessions for the authenticated user
 */
export const listUserSessions = api(
  {
    method: "GET",
    path: "/intelligence/sessions",
    auth: true,
  },
  async (request: {
    limit?: number;
    status?: "active" | "idle" | "expired";
  }): Promise<{
    sessions: SessionInfoResponseDto[];
    total_count: number;
    active_count: number;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();
      
      const limit = request.limit || 50;
      const statusFilter = request.status;

      log.info("Listing user sessions", {
        userId: authContext.userId,
        tenantId: authContext.tenantId,
        limit,
        statusFilter,
      });

      // In a real implementation, this would query the session store
      // For now, we'll return mock data showing the expected structure
      
      // Get active session count
      const activeCount = await sessionService.getActiveSessionCount();
      
      // Mock session data (in real implementation, fetch from store)
      const sessions: SessionInfoResponseDto[] = [
        {
          session_id: `session_${authContext.userId}_1`,
          created_at: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
          last_activity: new Date(Date.now() - 300000).toISOString(), // 5 minutes ago
          context: {
            conversation_step: "workflow_creation",
            last_intent: "create_workflow",
            confidence: 0.85,
          },
          message_count: 5,
          status: "active",
        },
        {
          session_id: `session_${authContext.userId}_2`,
          created_at: new Date(Date.now() - 7200000).toISOString(), // 2 hours ago
          last_activity: new Date(Date.now() - 1800000).toISOString(), // 30 minutes ago
          context: {
            conversation_step: "requirements_gathering",
            last_intent: "analyze_data",
            confidence: 0.72,
          },
          message_count: 3,
          status: "idle",
        },
      ];

      // Filter by status if provided
      const filteredSessions = statusFilter 
        ? sessions.filter(s => s.status === statusFilter)
        : sessions;

      // Apply limit
      const limitedSessions = filteredSessions.slice(0, limit);

      const response = {
        sessions: limitedSessions,
        total_count: filteredSessions.length,
        active_count: activeCount,
      };

      log.info("User sessions listed", {
        userId: authContext.userId,
        returnedCount: limitedSessions.length,
        totalCount: response.total_count,
        activeCount: response.active_count,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Error listing user sessions", {
        error,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/sessions",
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/sessions",
        method: "GET",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Cleanup expired sessions
 * Administrative endpoint to clean up old/expired sessions
 */
export const cleanupSessions = api(
  {
    method: "POST",
    path: "/intelligence/sessions/cleanup",
    auth: true,
  },
  async (): Promise<{
    cleaned_count: number;
    remaining_count: number;
    cleanup_time: string;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user (could add admin role check here)
      const authContext = requireAuth();

      log.info("Starting session cleanup", {
        userId: authContext.userId,
        tenantId: authContext.tenantId,
      });

      // Cleanup expired sessions
      const cleanedCount = await sessionService.cleanup();
      const remainingCount = await sessionService.getActiveSessionCount();

      const response = {
        cleaned_count: cleanedCount,
        remaining_count: remainingCount,
        cleanup_time: new Date().toISOString(),
      };

      log.info("Session cleanup completed", {
        userId: authContext.userId,
        cleanedCount,
        remainingCount,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Error during session cleanup", {
        error,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/sessions/cleanup",
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/sessions/cleanup",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);