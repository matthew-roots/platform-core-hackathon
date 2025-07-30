import log from "encore.dev/log";
import { api } from "encore.dev/api";
import { db, work_item } from "~encore/clients";
import {
  HealthCheckResponse,
  HealthCheckStatus,
} from "@roots-ai/platform-types/health-check";

export const check = api.raw(
  { expose: true, method: "GET", path: "/health-check" },
  async (req, resp) => {
    // Reset state for each request
    const statuses: Record<string, HealthCheckStatus> = {};
    const errors: string[] = [];

    function handlePromiseResult(
      serviceName: string,
      promiseResult:
        | PromiseRejectedResult
        | PromiseFulfilledResult<HealthCheckResponse>,
    ) {
      if (promiseResult.status === "fulfilled") {
        statuses[serviceName] = promiseResult.value.status;
        return promiseResult.value;
      }

      statuses[serviceName] = HealthCheckStatus.unhealthy;
      const error =
        promiseResult.reason instanceof Error
          ? promiseResult.reason.message
          : String(promiseResult.reason);

      errors.push(error);

      return {
        status: HealthCheckStatus.unhealthy,
        info: {},
        error,
      };
    }

    const [dbPromise, workItemPromise] = await Promise.allSettled([
      db.healthCheck(),
      work_item.healthCheck(),
    ]);

    const dbStatus = handlePromiseResult("database", dbPromise);
    const workItemStatus = handlePromiseResult("workItem", workItemPromise);

    let status: HealthCheckStatus = HealthCheckStatus.healthy;
    for (const service in statuses) {
      log.debug(`Service ${service} status: ${statuses[service]}`);
      if (statuses[service] !== HealthCheckStatus.healthy) {
        status = HealthCheckStatus.unhealthy;
      }
    }

    const responseCode = status === HealthCheckStatus.healthy ? 200 : 503;
    const response: HealthCheckResponse = {
      status,
      info: {
        database: dbStatus.status,
        workItem: workItemStatus.status,
      },
      error: errors.length > 0 ? errors.join(", ") : undefined,
      dependencies: {
        db: dbStatus.status === HealthCheckStatus.healthy,
        workItem: workItemStatus.status === HealthCheckStatus.healthy,
      },
    };

    resp.writeHead(responseCode, { "Content-Type": "application/json" });
    resp.end(JSON.stringify(response));
  },
);

export const healthCheck = api(
  { expose: true, method: "GET", path: "/health" },
  async (): Promise<HealthCheckResponse> => {
    return {
      status: HealthCheckStatus.healthy,
      info: {},
    };
  },
);
