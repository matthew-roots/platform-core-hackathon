import { CounterService } from "@/work-item/domain/ports/services/counter.service";
import { prisma } from "@/db/connection";
import { IsUUID } from "@roots-ai/platform-types/validations";

/**
 * Postgres implementation of counter service using project_counters table
 */
export class PostgresCounterService implements CounterService {
  /**
   * Atomically allocates the next display ID for a project
   * Uses upsert with atomic increment to ensure thread safety
   */
  async allocateDisplayId(
    projectId: string & IsUUID,
    organizationId: string & IsUUID,
  ): Promise<number> {
    try {
      // Use transaction to ensure atomicity
      const result = await prisma.$transaction(async (tx) => {
        // Try to increment existing counter
        const updated = await tx.projectCounter.updateMany({
          where: {
            organizationId,
            projectId,
          },
          data: {
            lastValue: {
              increment: 1,
            },
          },
        });

        if (updated.count === 0) {
          // Counter doesn't exist, create it with value 1
          await tx.projectCounter.create({
            data: {
              organizationId,
              projectId,
              lastValue: 1,
            },
          });
          return 1;
        } else {
          // Get the updated value
          const counter = await tx.projectCounter.findUnique({
            where: {
              organizationId_projectId: {
                organizationId,
                projectId,
              },
            },
          });
          return counter!.lastValue;
        }
      });

      return result;
    } catch (error) {
      throw new Error(
        `Failed to allocate display ID for project ${projectId}: ${error}`,
      );
    }
  }
}
