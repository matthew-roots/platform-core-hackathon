/**
 * Health Routes
 * Health check and system status endpoints
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { HealthResponseDto, CapabilitiesResponseDto } from "../dto";
import { optionalAuth } from "../middleware/auth.middleware";
import { handleError } from "../middleware/error.middleware";
import { SessionService } from "../services/session.service";
import { MetricsService, RequestMetric } from "../services/metrics.service";
import { getIntelligenceService } from "../services/intelligence.service";

// Initialize services
const sessionService = new SessionService();
const metricsService = new MetricsService();

// Get the real intelligence service
const intelligenceService = getIntelligenceService();

/**
 * Health check endpoint
 * Returns overall service health and dependency status
 */
export const healthCheck = api(
  {
    method: "GET",
    path: "/intelligence/health",
    auth: false, // Health checks should be accessible without auth
  },
  async (): Promise<HealthResponseDto> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      log.debug("Performing health check");

      // Check service dependencies
      const [intelligenceHealth, sessionHealth] = await Promise.allSettled([
        intelligenceService.healthCheck(),
        checkSessionServiceHealth(),
      ]);

      // Determine overall health status
      const intelligenceHealthy = intelligenceHealth.status === 'fulfilled' && intelligenceHealth.value.healthy;
      const sessionHealthy = sessionHealth.status === 'fulfilled' && sessionHealth.value;
      
      const allHealthy = intelligenceHealthy && sessionHealthy;
      const anyHealthy = intelligenceHealthy || sessionHealthy;

      // Get health metrics
      const healthMetrics = metricsService.getHealthMetrics();

      const response: HealthResponseDto = {
        healthy: allHealthy,
        status: allHealthy ? "healthy" : anyHealthy ? "degraded" : "unhealthy",
        checks: {
          service: true, // The fact we can respond means the service is running
          dependencies: {
            redis: sessionHealthy,
            llm_backend: intelligenceHealthy,
          },
        },
        uptime: healthMetrics.uptime,
        version: "1.0.0",
        timestamp: new Date().toISOString(),
      };

      // Set appropriate status code based on health
      if (!allHealthy) {
        statusCode = anyHealthy ? 200 : 503; // Degraded = 200, Unhealthy = 503
      }

      log.info("Health check completed", {
        healthy: response.healthy,
        status: response.status,
        uptime: response.uptime,
        dependencies: response.checks.dependencies,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = 503;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Health check failed", {
        error,
        processingTime: Date.now() - startTime,
      });

      // Return unhealthy response even if there's an error
      return {
        healthy: false,
        status: "unhealthy",
        checks: {
          service: false,
          dependencies: {
            redis: false,
            llm_backend: false,
          },
        },
        uptime: 0,
        version: "1.0.0",
        timestamp: new Date().toISOString(),
      };
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/health",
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
 * Readiness check endpoint
 * Indicates if the service is ready to handle requests
 */
export const readinessCheck = api(
  {
    method: "GET",
    path: "/intelligence/ready",
    auth: false,
  },
  async (): Promise<{
    ready: boolean;
    checks: {
      intelligence_service: boolean;
      session_service: boolean;
      metrics_service: boolean;
    };
    timestamp: string;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      log.debug("Performing readiness check");

      // Check if critical services are ready
      const [intelligenceReady, sessionReady, metricsReady] = await Promise.allSettled([
        intelligenceService.healthCheck().then(result => result.healthy),
        checkSessionServiceHealth(),
        Promise.resolve(true), // Metrics service is always ready if we can call it
      ]);

      const checks = {
        intelligence_service: intelligenceReady.status === 'fulfilled' && intelligenceReady.value,
        session_service: sessionReady.status === 'fulfilled' && sessionReady.value,
        metrics_service: metricsReady.status === 'fulfilled' && metricsReady.value,
      };

      const ready = Object.values(checks).every(Boolean);

      if (!ready) {
        statusCode = 503;
      }

      const response = {
        ready,
        checks,
        timestamp: new Date().toISOString(),
      };

      log.info("Readiness check completed", {
        ready,
        checks,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = 503;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Readiness check failed", {
        error,
        processingTime: Date.now() - startTime,
      });

      return {
        ready: false,
        checks: {
          intelligence_service: false,
          session_service: false,
          metrics_service: false,
        },
        timestamp: new Date().toISOString(),
      };
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/ready",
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
 * Liveness check endpoint
 * Simple endpoint to verify the service is alive
 */
export const livenessCheck = api(
  {
    method: "GET",
    path: "/intelligence/alive",
    auth: false,
  },
  async (): Promise<{
    alive: boolean;
    timestamp: string;
    uptime: number;
  }> => {
    const startTime = Date.now();

    try {
      const healthMetrics = metricsService.getHealthMetrics();
      
      const response = {
        alive: true,
        timestamp: new Date().toISOString(),
        uptime: healthMetrics.uptime,
      };

      log.debug("Liveness check completed", {
        uptime: response.uptime,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      log.error("Liveness check failed", {
        error: err instanceof Error ? err.message : String(err),
        processingTime: Date.now() - startTime,
      });

      // Even if there's an error, we're still alive if we can respond
      return {
        alive: true,
        timestamp: new Date().toISOString(),
        uptime: 0,
      };
    } finally {
      // Record metrics (don't fail if this errors)
      try {
        const metric: RequestMetric = {
          endpoint: "/intelligence/alive",
          method: "GET",
          statusCode: 200,
          processingTime: Date.now() - startTime,
          timestamp: Date.now(),
        };
        metricsService.recordRequest(metric);
      } catch (metricsError) {
        // Ignore metrics errors for liveness check
      }
    }
  }
);

/**
 * Get service capabilities
 * Returns information about what the service can do
 */
export const getCapabilities = api(
  {
    method: "GET",
    path: "/intelligence/capabilities",
    auth: false, // Capabilities can be public
  },
  async (): Promise<CapabilitiesResponseDto> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Optional authentication to provide user-specific capabilities
      const authContext = optionalAuth();

      log.info("Getting service capabilities", {
        authenticated: !!authContext,
        userId: authContext?.userId,
      });

      // Get capabilities from intelligence service
      const capabilities = await intelligenceService.getCapabilities();

      log.info("Capabilities retrieved", {
        featureCount: capabilities.features.length,
        modelCount: capabilities.models.length,
        authenticated: !!authContext,
        processingTime: Date.now() - startTime,
      });

      return capabilities;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);
      
      log.error("Error getting capabilities", {
        error,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/capabilities",
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/capabilities",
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
 * Get service version and build information
 * Returns version, build date, and environment information
 */
export const getVersion = api(
  {
    method: "GET",
    path: "/intelligence/version",
    auth: false,
  },
  async (): Promise<{
    version: string;
    build_date: string;
    git_commit?: string;
    environment: string;
    dependencies: {
      node_version: string;
      encore_version: string;
    };
  }> => {
    const startTime = Date.now();

    try {
      log.debug("Getting version information");

      const response = {
        version: "1.0.0",
        build_date: new Date().toISOString(), // In real app, this would be build time
        git_commit: process.env.GIT_COMMIT || "unknown",
        environment: process.env.NODE_ENV || "development",
        dependencies: {
          node_version: process.version,
          encore_version: "1.40.0", // Would get from package.json in real app
        },
      };

      log.debug("Version information retrieved", {
        version: response.version,
        environment: response.environment,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      log.error("Error getting version", {
        error: err instanceof Error ? err.message : String(err),
        processingTime: Date.now() - startTime,
      });

      // Return basic version info even if there's an error
      return {
        version: "1.0.0",
        build_date: new Date().toISOString(),
        environment: "unknown",
        dependencies: {
          node_version: process.version,
          encore_version: "unknown",
        },
      };
    } finally {
      // Record metrics
      try {
        const metric: RequestMetric = {
          endpoint: "/intelligence/version",
          method: "GET",
          statusCode: 200,
          processingTime: Date.now() - startTime,
          timestamp: Date.now(),
        };
        metricsService.recordRequest(metric);
      } catch (metricsError) {
        // Ignore metrics errors for version endpoint
      }
    }
  }
);

// Helper function to check session service health
async function checkSessionServiceHealth(): Promise<boolean> {
  try {
    // Try to get active session count as a health check
    await sessionService.getActiveSessionCount();
    return true;
  } catch (error) {
    log.warn("Session service health check failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}