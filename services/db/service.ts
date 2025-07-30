import { api } from "encore.dev/api";
import { prisma } from "@/db/connection";
import {
  HealthCheckResponse,
  HealthCheckStatus,
} from "@roots-ai/platform-types/health-check";
import log from "encore.dev/log";

export const healthCheck = api(
  { expose: false, method: "GET", path: "/db/health-check" },
  async (): Promise<HealthCheckResponse> => {
    try {
      const dbStatus = await prisma.$queryRaw<{
        status: number;
      }>`SELECT 1 AS status`;

      return {
        status: HealthCheckStatus.healthy,
        info: {
          database:
            dbStatus.status === 1
              ? HealthCheckStatus.healthy
              : HealthCheckStatus.unhealthy,
        },
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      log.error("Database health check failed", { error: errorMessage });

      return {
        status: HealthCheckStatus.unhealthy,
        info: {
          database: HealthCheckStatus.unhealthy,
        },
        error: errorMessage,
      };
    }
  },
);
