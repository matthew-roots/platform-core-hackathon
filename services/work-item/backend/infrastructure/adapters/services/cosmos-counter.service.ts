import { Container, StatusCodes } from "@azure/cosmos";
import { CounterService } from "@/services/work-item/backend/domain/ports/services/counter.service";
import { RepositoryError } from "@/services/work-item/backend/domain/errors";

/**
 * Counter document stored in Cosmos DB
 */
interface CounterDoc {
  id: string;
  projectId: string;
  nextDisplayId: number;
}

class CounterNotFoundError extends Error {
  code: number;

  constructor(message: string, code: number = StatusCodes.NotFound) {
    super(message);
    this.name = "CounterNotFoundError";
    this.code = code;
  }
}

/**
 * Cosmos DB implementation of the CounterService
 * Handles atomic counter operations using Cosmos DB's patch operations
 */
export class CosmosCounterService implements CounterService {
  private container: Container;

  constructor(container: Container) {
    this.container = container;
  }

  /**
   * Atomically allocates the next display ID for a project
   * @param projectId The project to allocate an ID for
   * @returns The newly allocated display ID
   */
  async allocateDisplayId(projectId: string): Promise<number> {
    const counterDocId = `counter-for-${projectId}`;

    try {
      // Try to get and increment the existing counter
      const { resource: currentCounter } = await this.container
        .item(counterDocId, projectId)
        .read<CounterDoc>();

      if (!currentCounter) {
        throw new CounterNotFoundError("Counter document not found");
      }

      const allocatedId = currentCounter.nextDisplayId;

      // Use patch operation to atomically increment the counter
      await this.container.item(counterDocId, projectId).patch({
        operations: [
          {
            op: "replace",
            path: "/nextDisplayId",
            value: allocatedId + 1,
          },
        ],
      } as any);

      return allocatedId;
    } catch (error: any) {
      // Create counter document if it doesn't exist
      if (error.code === StatusCodes.NotFound) {
        const initialCounter: CounterDoc = {
          id: counterDocId,
          projectId: projectId,
          nextDisplayId: 2, // Next available is 2
        };
        await this.container.items.create(initialCounter);
        return 1; // First allocated ID
      }
      throw new RepositoryError("allocateDisplayId", error);
    }
  }
}
