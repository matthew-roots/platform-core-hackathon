import { CosmosClient, Database, Container } from "@azure/cosmos";
import { TEST_UUIDS } from "../../../../../tests/utils/uuid-helpers";

// Cosmos DB emulator connection details
const COSMOS_EMULATOR_ENDPOINT = "https://localhost:8081";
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
    });
  }

  async setup(): Promise<void> {
    // Create test database
    const { database } = await this.client.databases.createIfNotExists({
      id: TEST_DATABASE_ID,
    });
    this.database = database;

    // Create Items container
    const { container: itemsContainer } = await database.containers.createIfNotExists({
      id: "Items",
      partitionKey: {
        paths: ["/tenantId", "/projectId", "/id"],
        version: 2,
      },
    });
    this.itemsContainer = itemsContainer;

    // Create ProjectCounter container
    const { container: counterContainer } = await database.containers.createIfNotExists({
      id: "ProjectCounter",
      partitionKey: {
        paths: ["/projectId"],
        version: 2,
      },
    });
    this.counterContainer = counterContainer;
  }

  async cleanup(): Promise<void> {
    if (!this.database) return;

    try {
      // Delete all test items (items with test UUID prefix)
      const query = `SELECT * FROM c WHERE STARTSWITH(c.tenantId, '${TEST_UUIDS.TENANT_1.substring(0, 8)}')`;
      
      if (this.itemsContainer) {
        const { resources: items } = await this.itemsContainer.items
          .query(query)
          .fetchAll();
        
        for (const item of items) {
          await this.itemsContainer.item(item.id, [item.tenantId, item.projectId, item.id]).delete();
        }
      }

      // Clean up counters
      if (this.counterContainer) {
        const { resources: counters } = await this.counterContainer.items
          .query(`SELECT * FROM c WHERE STARTSWITH(c.projectId, '${TEST_UUIDS.PROJECT_1.substring(0, 8)}')`)
          .fetchAll();
        
        for (const counter of counters) {
          await this.counterContainer.item(counter.id, [counter.projectId]).delete();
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