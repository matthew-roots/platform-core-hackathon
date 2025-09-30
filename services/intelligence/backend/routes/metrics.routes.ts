/**
 * Metrics Routes
 * System metrics and monitoring endpoints
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { MetricsResponseDto } from "../dto";
import { requireAuth, requireRole } from "../middleware/auth.middleware";
import { handleError } from "../middleware/error.middleware";
import { SessionService } from "../services/session.service";
import { MetricsService, RequestMetric } from "../services/metrics.service";

// Initialize services
const sessionService = new SessionService();
const metricsService = new MetricsService();

/**
 * Get system metrics
 * Returns comprehensive metrics about service performance and usage
 */
export const getMetrics = api(
  {
    method: "GET",
    path: "/intelligence/metrics",
    auth: true,
  },
  async (): Promise<MetricsResponseDto> => { // TODO undefined return
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user (could require admin role for sensitive metrics)
      const authContext = requireAuth();

      log.info("Getting system metrics", {
        userId: authContext.userId,
        organizationId: authContext.organizationId,
      });

      // Get session metrics
      const sessionMetrics = await sessionService.getSessionMetrics();

      // Get system metrics
      const systemMetrics = metricsService.getMetrics(sessionMetrics);

      log.info("Metrics retrieved", {
        userId: authContext.userId,
        totalRequests: systemMetrics.totalRequests,
        successRate: systemMetrics.successRate,
        activeSessions: systemMetrics.activeSessions,
        processingTime: Date.now() - startTime,
      });

      return systemMetrics;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error getting metrics", {
        error,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/metrics",
      });
    } finally {
      // Record metrics (but don't include this request to avoid recursion)
      try {
        const metric: RequestMetric = {
          endpoint: "/intelligence/metrics",
          method: "GET",
          statusCode,
          processingTime: Date.now() - startTime,
          timestamp: Date.now(),
          error,
        };
        metricsService.recordRequest(metric);
      } catch (metricsError) {
        // Ignore metrics recording errors for the metrics endpoint
      }
    }
  }
);

/**
 * Get detailed performance metrics
 * Returns detailed performance analytics (admin only)
 */
export const getPerformanceMetrics = api(
  {
    method: "GET",
    path: "/intelligence/metrics/performance",
    auth: true,
  },
  async (request: {
    time_range?: "1h" | "24h" | "7d" | "30d";
    include_trends?: boolean;
  }): Promise<{
    summary: {
      total_requests: number;
      average_response_time: number;
      p95_response_time: number;
      p99_response_time: number;
      error_rate: number;
      throughput: number;
    };
    endpoints: Array<{
      endpoint: string;
      count: number;
      avgTime: number;
      error_rate: number;
    }>;
    trends?: Array<{
      timestamp: string;
      requests: number;
      average_response_time: number;
      errors: number;
    }>;
    time_range: string;
    generated_at: string;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Require admin role for detailed performance metrics
      const authContext = requireRole("admin");

      const timeRange = request.time_range || "24h";
      const includeTrends = request.include_trends || false;

      log.info("Getting performance metrics", {
        userId: authContext.userId,
        timeRange,
        includeTrends,
      });

      // Get detailed metrics from metrics service
      const detailedMetrics = metricsService.getDetailedMetrics();

      // Calculate percentiles (mock implementation)
      const responseTimes = detailedMetrics.recentRequests.map(r => r.processingTime);
      const sortedTimes = responseTimes.sort((a, b) => a - b);

      const p95Index = Math.floor(sortedTimes.length * 0.95);
      const p99Index = Math.floor(sortedTimes.length * 0.99);

      const summary = {
        total_requests: detailedMetrics.recentRequests.length,
        average_response_time: responseTimes.length > 0
          ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
          : 0,
        p95_response_time: sortedTimes[p95Index] || 0,
        p99_response_time: sortedTimes[p99Index] || 0,
        error_rate: detailedMetrics.recentRequests.length > 0
          ? detailedMetrics.recentRequests.filter(r => r.statusCode >= 400).length / detailedMetrics.recentRequests.length
          : 0,
        throughput: detailedMetrics.recentRequests.length / 60, // requests per minute
      };

      const response = {
        summary,
        endpoints: detailedMetrics.topEndpoints,
        trends: includeTrends ? detailedMetrics.performanceTrends : undefined,
        time_range: timeRange,
        generated_at: new Date().toISOString(),
      };

      log.info("Performance metrics retrieved", {
        userId: authContext.userId,
        totalRequests: summary.total_requests,
        avgResponseTime: summary.average_response_time,
        errorRate: summary.error_rate,
        endpointCount: detailedMetrics.topEndpoints.length,
        processingTime: Date.now() - startTime,
      });

      return response; // TODO

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error getting performance metrics", {
        error,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/metrics/performance",
      });
    } finally {
      // Record metrics
      try {
        const metric: RequestMetric = {
          endpoint: "/intelligence/metrics/performance",
          method: "GET",
          statusCode,
          processingTime: Date.now() - startTime,
          timestamp: Date.now(),
          error,
        };
        metricsService.recordRequest(metric);
      } catch (metricsError) {
        // Ignore metrics recording errors
      }
    }
  }
);

/**
 * Get usage analytics
 * Returns usage patterns and user behavior analytics
 */
export const getUsageAnalytics = api(
  {
    method: "GET",
    path: "/intelligence/metrics/usage",
    auth: true,
  },
  async (request: {
    time_range?: "1h" | "24h" | "7d" | "30d";
    group_by?: "hour" | "day" | "week";
  }): Promise<{
    usage_summary: {
      total_sessions: number;
      unique_users: number;
      total_requests: number;
      average_session_duration: number;
    };
    endpoint_usage: Array<{
      endpoint: string;
      usage_count: number;
      percentage: number;
    }>;
    user_activity: Array<{
      time_period: string;
      active_users: number;
      new_sessions: number;
      total_requests: number;
    }>;
    top_features: Array<{
      feature: string;
      usage_count: number;
      growth_rate: number;
    }>;
    time_range: string;
    generated_at: string;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();

      const timeRange = request.time_range || "24h";
      const groupBy = request.group_by || "hour";

      log.info("Getting usage analytics", {
        userId: authContext.userId,
        organizationId: authContext.organizationId,
        timeRange,
        groupBy,
      });

      // Get current metrics
      const sessionMetrics = await sessionService.getSessionMetrics();
      const systemMetrics = metricsService.getMetrics(sessionMetrics);

      // Generate mock usage analytics (in real implementation, this would come from actual data)
      const response = {
        usage_summary: {
          total_sessions: sessionMetrics.totalCreated,
          unique_users: Math.floor(sessionMetrics.totalCreated * 0.8), // Assume 80% unique users
          total_requests: systemMetrics.totalRequests,
          average_session_duration: sessionMetrics.averageDuration,
        },
        endpoint_usage: [
          { endpoint: "/intelligence/process", usage_count: systemMetrics.requestCounts.process, percentage: 40 },
          { endpoint: "/intelligence/analyze-intent", usage_count: systemMetrics.requestCounts.analysis, percentage: 25 },
          { endpoint: "/intelligence/generate-recommendations", usage_count: systemMetrics.requestCounts.recommendations, percentage: 20 },
          { endpoint: "/intelligence/synthesize-response", usage_count: systemMetrics.requestCounts.synthesis, percentage: 15 },
        ],
        user_activity: [
          { time_period: "current_hour", active_users: sessionMetrics.activeCount, new_sessions: 5, total_requests: 50 },
          { time_period: "previous_hour", active_users: sessionMetrics.activeCount - 2, new_sessions: 3, total_requests: 35 },
          { time_period: "2_hours_ago", active_users: sessionMetrics.activeCount - 5, new_sessions: 8, total_requests: 60 },
        ],
        top_features: [
          { feature: "workflow_creation", usage_count: 150, growth_rate: 0.15 },
          { feature: "intent_analysis", usage_count: 120, growth_rate: 0.08 },
          { feature: "recommendations", usage_count: 100, growth_rate: 0.22 },
          { feature: "synthesis", usage_count: 80, growth_rate: 0.18 },
        ],
        time_range: timeRange,
        generated_at: new Date().toISOString(),
      };

      log.info("Usage analytics retrieved", {
        userId: authContext.userId,
        totalSessions: response.usage_summary.total_sessions,
        uniqueUsers: response.usage_summary.unique_users,
        totalRequests: response.usage_summary.total_requests,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error getting usage analytics", {
        error,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/metrics/usage",
      });
    } finally {
      // Record metrics
      try {
        const metric: RequestMetric = {
          endpoint: "/intelligence/metrics/usage",
          method: "GET",
          statusCode,
          processingTime: Date.now() - startTime,
          timestamp: Date.now(),
          error,
        };
        metricsService.recordRequest(metric);
      } catch (metricsError) {
        // Ignore metrics recording errors
      }
    }
  }
);

/**
 * Reset metrics (admin only)
 * Clears all collected metrics data
 */
export const resetMetrics = api(
  {
    method: "POST",
    path: "/intelligence/metrics/reset",
    auth: true,
  },
  async (): Promise<{
    success: boolean;
    message: string;
    reset_at: string;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Require admin role for metrics reset
      const authContext = requireRole("admin");

      log.warn("Resetting metrics", {
        userId: authContext.userId,
        organizationId: authContext.organizationId,
      });

      // Reset metrics
      metricsService.reset();

      const response = {
        success: true,
        message: "Metrics have been reset successfully",
        reset_at: new Date().toISOString(),
      };

      log.warn("Metrics reset completed", {
        userId: authContext.userId,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error resetting metrics", {
        error,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/metrics/reset",
      });
    } finally {
      // Don't record this request since we just reset metrics
      // The reset itself will start fresh metric collection
    }
  }
);

/**
 * Export metrics data (admin only)
 * Exports metrics in various formats for external analysis
 */
export const exportMetrics = api(
  {
    method: "GET",
    path: "/intelligence/metrics/export",
    auth: true,
  },
  async (request: {
    format?: "json" | "csv" | "prometheus";
    time_range?: "1h" | "24h" | "7d" | "30d";
  }): Promise<{
    data: string;
    format: string;
    time_range: string;
    exported_at: string;
    record_count: number;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Require admin role for metrics export
      const authContext = requireRole("admin");

      const format = request.format || "json";
      const timeRange = request.time_range || "24h";

      log.info("Exporting metrics", {
        userId: authContext.userId,
        format,
        timeRange,
      });

      // Get detailed metrics
      const detailedMetrics = metricsService.getDetailedMetrics();
      const sessionMetrics = await sessionService.getSessionMetrics();
      const systemMetrics = metricsService.getMetrics(sessionMetrics);

      let exportedData: string;
      let recordCount: number;

      switch (format) {
        case "csv":
          // Convert to CSV format
          const csvRows = [
            "endpoint,method,status_code,processing_time,timestamp",
            ...detailedMetrics.recentRequests.map(r =>
              `${r.endpoint},${r.method},${r.statusCode},${r.processingTime},${new Date(r.timestamp).toISOString()}`
            )
          ];
          exportedData = csvRows.join("\n");
          recordCount = detailedMetrics.recentRequests.length;
          break;

        case "prometheus":
          // Convert to Prometheus format
          exportedData = [
            `# HELP intelligence_requests_total Total number of requests`,
            `# TYPE intelligence_requests_total counter`,
            `intelligence_requests_total ${systemMetrics.totalRequests}`,
            ``,
            `# HELP intelligence_response_time_seconds Response time in seconds`,
            `# TYPE intelligence_response_time_seconds histogram`,
            `intelligence_response_time_seconds_sum ${systemMetrics.averageProcessingTime * systemMetrics.totalRequests / 1000}`,
            `intelligence_response_time_seconds_count ${systemMetrics.totalRequests}`,
            ``,
            `# HELP intelligence_sessions_active Currently active sessions`,
            `# TYPE intelligence_sessions_active gauge`,
            `intelligence_sessions_active ${systemMetrics.activeSessions}`,
          ].join("\n");
          recordCount = 3; // Number of metrics
          break;

        case "json":
        default:
          // Export as JSON
          const jsonData = {
            system_metrics: systemMetrics,
            session_metrics: sessionMetrics,
            detailed_metrics: detailedMetrics,
            export_metadata: {
              format,
              time_range: timeRange,
              exported_at: new Date().toISOString(),
            },
          };
          exportedData = JSON.stringify(jsonData, null, 2);
          recordCount = detailedMetrics.recentRequests.length;
          break;
      }

      const response = {
        data: exportedData,
        format,
        time_range: timeRange,
        exported_at: new Date().toISOString(),
        record_count: recordCount,
      };

      log.info("Metrics exported", {
        userId: authContext.userId,
        format,
        recordCount,
        dataSize: exportedData.length,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error exporting metrics", {
        error,
        format: request?.format,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/metrics/export",
        format: request?.format,
      });
    } finally {
      // Record metrics
      try {
        const metric: RequestMetric = {
          endpoint: "/intelligence/metrics/export",
          method: "GET",
          statusCode,
          processingTime: Date.now() - startTime,
          timestamp: Date.now(),
          error,
        };
        metricsService.recordRequest(metric);
      } catch (metricsError) {
        // Ignore metrics recording errors
      }
    }
  }
);
