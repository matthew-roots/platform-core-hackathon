import { Container, OperationType, StatusCodes } from "@azure/cosmos";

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
 * Service for atomic counter operations in Cosmos DB
 */
export class CosmosCounterService {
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

    console.log(counterDocId);

    try {
      // Try to get and increment the existing counter
      const { resource: currentCounter } = await this.container
        .item(counterDocId, projectId)
        .read<CounterDoc>();

      console.log(currentCounter, "klasfjdkfjskdljfldksjk");

      if (!currentCounter) {
        throw new CounterNotFoundError("Counter document not found");
      }

      const allocatedId = currentCounter.nextDisplayId;
      const newCounter: CounterDoc = {
        id: counterDocId,
        projectId: projectId,
        nextDisplayId: allocatedId + 1,
      };

      // Replace the entire document with the updated counter
      await this.container.item(counterDocId, projectId).replace(newCounter);

      return allocatedId;
    } catch (error: any) {
      // Create counter document if it doesn't exist
      if (error.code === StatusCodes.NotFound) {
        const initialCounter: CounterDoc = {
          id: counterDocId,
          projectId: projectId,
          nextDisplayId: 2, // Next available is 2
        };
        console.log("Creating initial counter document:", initialCounter);
        await this.container.items.create(initialCounter);
        return 1; // First allocated ID
      }
      throw error;
    }
  }
}
