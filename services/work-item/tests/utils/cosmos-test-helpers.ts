import { CosmosClient, Database, Container } from "@azure/cosmos";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { Agent } from "https";

// Cosmos DB emulator connection details
const COSMOS_EMULATOR_ENDPOINT = "http://localhost:8081";
const COSMOS_EMULATOR_KEY = "C2y6yDjf5/R+ob0N8A7Cgv30VRDJIWEHLM+4QDU5DE2nQ9nDuVTqobD4b8mGGyPMbIZnqyMsEcaGQy67XIw/Jw==";
const TEST_DATABASE_ID = "test-work-items";

export class CosmosTestHelper {
  private client: CosmosClient;
  private database: Database | null = null;
  private itemsContainer: Container | null = null;
  private counterContainer: Container | null = null;

  constructor() {
    this.client = new CosmosClient({
      endpoint: COSMOS_EMULATOR_ENDPOINT,
      key: COSMOS_EMULATOR_KEY,
      connectionPolicy: {
        enableEndpointDiscovery: false,
        requestTimeout: 60000,
        retryOptions: {
          maxRetryAttemptCount: 3,
          fixedRetryIntervalInMilliseconds: 1000,
          maxWaitTimeInSeconds: 60,
        },
      },
      // Additional options for emulator compatibility
      agent: new Agent({ rejectUnauthorized: false }),
      // Force consistency level for emulator
      consistencyLevel: "Session" as any,
    });
  }

  async setup(): Promise<void> {
    // Create test database
    const { database } = await this.client.databases.createIfNotExists({
      id: TEST_DATABASE_ID,
    });
    this.database = database;

    // For tests, recreate containers to ensure clean state
    await this.recreateContainers();
  }

  async recreateContainers(): Promise<void> {
    if (!this.database) {
      throw new Error("Database not initialized");
    }

    try {
      // Delete containers if they exist
      try {
        await this.database.container("Items").delete();
      } catch (error: any) {
        // Ignore if container doesn't exist
        if (error.code !== 404) {
          console.warn("Error deleting Items container:", error.message);
        }
      }

      try {
        await this.database.container("ProjectCounter").delete();
      } catch (error: any) {
        // Ignore if container doesn't exist
        if (error.code !== 404) {
          console.warn("Error deleting ProjectCounter container:", error.message);
        }
      }

      // Wait a moment for deletion to complete
      await new Promise(resolve => setTimeout(resolve, 1000));
    } catch (error) {
      console.warn("Error during container cleanup:", error);
    }

    // Create Items container with production partition key configuration
    const { container: itemsContainer } = await this.database.containers.create({
      id: "Items",
      partitionKey: {
        paths: ["/tenantId", "/projectId", "/id"],
        version: 2,
        kind: "MultiHash" as any,
      },
    });
    this.itemsContainer = itemsContainer;

    // Create ProjectCounter container
    const { container: counterContainer } = await this.database.containers.create({
      id: "ProjectCounter",
      partitionKey: {
        paths: ["/projectId"],
        version: 2,
        kind: "Hash" as any,
      },
    });
    this.counterContainer = counterContainer;
  }

  async cleanup(): Promise<void> {
    if (!this.database) return;

    try {
      // Delete all test items (items with test UUID prefix)
      const query = `SELECT c.id, c.tenantId, c.projectId FROM c WHERE STARTSWITH(c.tenantId, '${TEST_UUIDS.TENANT_1.substring(0, 8)}')`;
      
      if (this.itemsContainer) {
        const { resources: items } = await this.itemsContainer.items
          .query(query)
          .fetchAll();
        
        for (const item of items) {
          try {
            await this.itemsContainer.item(item.id, [item.tenantId, item.projectId, item.id]).delete();
          } catch (deleteError: any) {
            // Skip not found errors during cleanup
            if (deleteError.code !== 404) {
              console.warn(`Failed to delete item ${item.id}:`, deleteError.message);
            }
          }
        }
      }

      // Clean up counters
      if (this.counterContainer) {
        const { resources: counters } = await this.counterContainer.items
          .query(`SELECT c.id, c.projectId FROM c WHERE STARTSWITH(c.projectId, '${TEST_UUIDS.PROJECT_1.substring(0, 8)}')`)
          .fetchAll();
        
        for (const counter of counters) {
          try {
            await this.counterContainer.item(counter.id, [counter.projectId]).delete();
          } catch (deleteError: any) {
            // Skip not found errors during cleanup
            if (deleteError.code !== 404) {
              console.warn(`Failed to delete counter ${counter.id}:`, deleteError.message);
            }
          }
        }
      }
    } catch (error) {
      console.error("Error cleaning up test data:", error);
    }
  }

  async seedTestData(data: any[]): Promise<void> {
    if (!this.itemsContainer) {
      throw new Error("Container not initialized. Call setup() first.");
    }

    for (const item of data) {
      await this.itemsContainer.items.create(item);
    }
  }

  async getItemById(id: string, tenantId: string, projectId: string): Promise<any> {
    if (!this.itemsContainer) {
      throw new Error("Container not initialized. Call setup() first.");
    }

    const { resource } = await this.itemsContainer
      .item(id, [tenantId, projectId, id])
      .read();
    return resource;
  }

  async queryItems(query: string, parameters?: any[]): Promise<any[]> {
    if (!this.itemsContainer) {
      throw new Error("Container not initialized. Call setup() first.");
    }

    const { resources } = await this.itemsContainer.items
      .query({ query, parameters })
      .fetchAll();
    return resources;
  }

  getClient(): CosmosClient {
    return this.client;
  }

  getDatabase(): Database {
    if (!this.database) {
      throw new Error("Database not initialized. Call setup() first.");
    }
    return this.database;
  }

  getItemsContainer(): Container {
    if (!this.itemsContainer) {
      throw new Error("Items container not initialized. Call setup() first.");
    }
    return this.itemsContainer;
  }

  getCounterContainer(): Container {
    if (!this.counterContainer) {
      throw new Error("Counter container not initialized. Call setup() first.");
    }
    return this.counterContainer;
  }
}

// Singleton instance for tests
export const cosmosTestHelper = new CosmosTestHelper();