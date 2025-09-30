import { getTemporalClient } from "./client";
import { TemporalHealthCheckResponse } from "./temporal.interfaces";
import log from "encore.dev/log";

export class TemporalController {
  /**
   * Health check endpoint for Temporal service
   */
  static async healthCheck(): Promise<TemporalHealthCheckResponse> {
    try {
      log.info("Starting Temporal health check");

      // Try to get the client and check system info directly
      const client = await getTemporalClient();
      const systemInfo = await client.workflowService.getSystemInfo({});

      log.info("Temporal health check successful", { systemInfo });

      return {
        status: "healthy",
        message: "Temporal service is healthy and connected"
        // Don't include systemInfo as it contains non-serializable functions
      };
    } catch (error) {
      log.error("Temporal health check failed", {
        error: error instanceof Error ? error.message : String(error)
      });
      return {
        status: "unhealthy",
        message: `Health check failed: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }
}
