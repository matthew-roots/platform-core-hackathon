/**
 * Metrics Service
 * Tracks request counts, processing times, and system metrics
 */

import log from "encore.dev/log";

export interface RequestMetric {
  endpoint: string;
  method: string;
  statusCode: number;
  processingTime: number;
  timestamp: number;
  sessionId?: string;
  organizationId?: string;
  userId?: string;
  error?: string;
}

export interface SystemMetrics {
  totalRequests: number;
  averageProcessingTime: number;
  successRate: number;
  activeSessions: number;
  requestCounts: {
    process: number;
    analysis: number;
    recommendations: number;
    synthesis: number;
  };
  errorCounts: {
    total: number;
    byType: Record<string, number>;
  };
  sessionMetrics: {
    activeCount: number;
    averageDuration: number;
    totalCreated: number;
  };
  timestamp: string;
}

export class MetricsService {
  private metrics: RequestMetric[] = [];
  private readonly maxMetricsHistory = 10000; // Keep last 10k metrics
  private startTime = Date.now();

  recordRequest(metric: RequestMetric): void {
    this.metrics.push(metric);

    // Cleanup old metrics to prevent memory issues
    if (this.metrics.length > this.maxMetricsHistory) {
      this.metrics = this.metrics.slice(-this.maxMetricsHistory);
    }

    // Log significant events
    if (metric.statusCode >= 400) {
      log.warn("Request failed", {
        endpoint: metric.endpoint,
        statusCode: metric.statusCode,
        processingTime: metric.processingTime,
        error: metric.error,
        sessionId: metric.sessionId,
      });
    } else if (metric.processingTime > 5000) {
      log.warn("Slow request detected", {
        endpoint: metric.endpoint,
        processingTime: metric.processingTime,
        sessionId: metric.sessionId,
      });
    }
  }

  getMetrics(sessionMetrics?: {
    activeCount: number;
    averageDuration: number;
    totalCreated: number;
  }): SystemMetrics {
    const now = Date.now();
    const recentMetrics = this.metrics.filter(m => now - m.timestamp < 3600000); // Last hour

    const totalRequests = recentMetrics.length;
    const successfulRequests = recentMetrics.filter(m => m.statusCode < 400).length;
    const successRate = totalRequests > 0 ? successfulRequests / totalRequests : 1;

    const processingTimes = recentMetrics.map(m => m.processingTime);
    const averageProcessingTime = processingTimes.length > 0
      ? processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length
      : 0;

    // Count requests by endpoint
    const requestCounts = {
      process: recentMetrics.filter(m => m.endpoint.includes("/process")).length,
      analysis: recentMetrics.filter(m => m.endpoint.includes("/analyze")).length,
      recommendations: recentMetrics.filter(m => m.endpoint.includes("/recommendations")).length,
      synthesis: recentMetrics.filter(m => m.endpoint.includes("/synthesize")).length,
    };

    // Count errors by type
    const errorMetrics = recentMetrics.filter(m => m.statusCode >= 400);
    const errorCounts = {
      total: errorMetrics.length,
      byType: errorMetrics.reduce((acc, metric) => {
        const errorType = this.getErrorType(metric.statusCode);
        acc[errorType] = (acc[errorType] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };

    return {
      totalRequests,
      averageProcessingTime: Math.round(averageProcessingTime),
      successRate: Math.round(successRate * 100) / 100,
      activeSessions: sessionMetrics?.activeCount || 0,
      requestCounts,
      errorCounts,
      sessionMetrics: sessionMetrics || {
        activeCount: 0,
        averageDuration: 0,
        totalCreated: 0,
      },
      timestamp: new Date().toISOString(),
    };
  }

  getHealthMetrics(): {
    uptime: number;
    requestRate: number;
    errorRate: number;
    averageResponseTime: number;
  } {
    const now = Date.now();
    const uptime = Math.round((now - this.startTime) / 1000);

    const recentMetrics = this.metrics.filter(m => now - m.timestamp < 300000); // Last 5 minutes
    const requestRate = recentMetrics.length / 5; // Requests per minute

    const errorCount = recentMetrics.filter(m => m.statusCode >= 400).length;
    const errorRate = recentMetrics.length > 0 ? errorCount / recentMetrics.length : 0;

    const processingTimes = recentMetrics.map(m => m.processingTime);
    const averageResponseTime = processingTimes.length > 0
      ? processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length
      : 0;

    return {
      uptime,
      requestRate: Math.round(requestRate * 100) / 100,
      errorRate: Math.round(errorRate * 100) / 100,
      averageResponseTime: Math.round(averageResponseTime),
    };
  }

  private getErrorType(statusCode: number): string {
    if (statusCode >= 500) return "server_error";
    if (statusCode === 404) return "not_found";
    if (statusCode === 401) return "unauthorized";
    if (statusCode === 403) return "forbidden";
    if (statusCode === 400) return "bad_request";
    if (statusCode === 429) return "rate_limited";
    return "client_error";
  }

  reset(): void {
    this.metrics = [];
    this.startTime = Date.now();
    log.info("Metrics service reset");
  }

  getDetailedMetrics(): {
    recentRequests: RequestMetric[];
    topEndpoints: Array<{ endpoint: string; count: number; avgTime: number; error_rate: number }>;
    errorDistribution: Record<string, number>;
    performanceTrends: Array<{ hour: number; avgTime: number; requests: number }>;
  } {
    const now = Date.now();
    const recentMetrics = this.metrics.filter(m => now - m.timestamp < 3600000);

    // Top endpoints by request count
    const endpointStats = recentMetrics.reduce((acc, metric) => {
      const key = `${metric.method} ${metric.endpoint}`;
      if (!acc[key]) {
        acc[key] = { count: 0, totalTime: 0 };
      }
      acc[key].count++;
      acc[key].totalTime += metric.processingTime;
      return acc;
    }, {} as Record<string, { count: number; totalTime: number }>);

    const topEndpoints = Object.entries(endpointStats)
      .map(([endpoint, stats]) => ({
        endpoint,
        count: stats.count,
        avgTime: Math.round(stats.totalTime / stats.count),
        error_rate: recentMetrics.filter(m => `${m.method} ${m.endpoint}` === endpoint && m.statusCode >= 400).length / stats.count, // TODO: ? added this to fix type errors, copilot generated the rest
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Error distribution
    const errorDistribution = recentMetrics
      .filter(m => m.statusCode >= 400)
      .reduce((acc, metric) => {
        acc[metric.statusCode] = (acc[metric.statusCode] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

    // Performance trends (hourly buckets)
    const hourlyStats = Array.from({ length: 24 }, (_, i) => {
      const hourStart = now - (i + 1) * 3600000;
      const hourEnd = now - i * 3600000;
      const hourMetrics = this.metrics.filter(
        m => m.timestamp >= hourStart && m.timestamp < hourEnd
      );

      const avgTime = hourMetrics.length > 0
        ? hourMetrics.reduce((sum, m) => sum + m.processingTime, 0) / hourMetrics.length
        : 0;

      return {
        hour: 23 - i,
        avgTime: Math.round(avgTime),
        requests: hourMetrics.length,
      };
    });

    return {
      recentRequests: recentMetrics.slice(-100), // Last 100 requests
      topEndpoints,
      errorDistribution,
      performanceTrends: hourlyStats,
    };
  }
}
