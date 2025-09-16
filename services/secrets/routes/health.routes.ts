import { api } from "encore.dev/api";
import { HealthController } from "../controllers/health.controller";
import type { HealthCheckResponseDto } from "../dto/health-check-response.dto";

export const healthCheck = api(
  { method: "GET", path: "/secrets/health", expose: true },
  async (): Promise<HealthCheckResponseDto> => {
    return await HealthController.healthCheck();
  },
);
