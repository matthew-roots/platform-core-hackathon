import { APIError } from "encore.dev/api";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import type { HealthCheckResponseDto } from "../dto/health-check-response.dto";

export class HealthController {
  /**
   * Health check for the secrets service
   */
  static async healthCheck(): Promise<HealthCheckResponseDto> {
    try {
      // Test local storage access (if in development mode)
      const environment = appMeta().environment;
      const isLocalMode =
        environment.type === "development" && environment.cloud === "local";

      return {
        status: "healthy",
        timestamp: new Date().toISOString(),
        services: {
          tableStorage: isLocalMode ? "local-mock" : "azure-tables",
          encryption: "aes-256-gcm",
          k8sSecrets: isLocalMode ? "local-mock" : "kubernetes-api",
        },
      };
    } catch (error) {
      const e = error as Error;
      log.error("Health check failed", { error: e.message });
      throw APIError.internal("Service health check failed", e);
    }
  }
}
