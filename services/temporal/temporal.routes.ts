import { api } from "encore.dev/api";
import { TemporalController } from "./temporal.controller";
import { TemporalHealthCheckResponse } from "./temporal.interfaces";

/**
 * Health check endpoint for Temporal service
 * Checks if Temporal server is accessible and healthy
 */
export const health = api(
  { method: "GET", path: "/temporal/health" },
  async (): Promise<TemporalHealthCheckResponse> => {
    return await TemporalController.healthCheck();
  }
);
