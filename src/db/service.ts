import { api } from "encore.dev/api";
import { prisma } from "@/db/connection";
import { HealthCheckResponse, HealthCheckStatus } from "@/_shared/health-check";

export const healthCheck = api(
  { expose: false, method: "GET", path: "/db/health-check" },
  async (): Promise<HealthCheckResponse> => {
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
  },
);
