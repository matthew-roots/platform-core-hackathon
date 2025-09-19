import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { CreateEnvironmentRequestDto } from "../dto/create-environment.dto";
import type { ListEnvironmentsRequestDto } from "../dto/list-environments.dto"
import { AzureTableStorageClient } from "../utils/azure-table-client.utils";
import { createEnvironment, listEnvironments, getEnvironment, updateEnvironment, deleteEnvironment } from "../routes/environment.routes";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";

// Use a consistent tenant ID for all tests
const TEST_TENANT_ID = TEST_UUIDS.TENANT_1;

/**
 * Clean up test data from Azurite tables before/after each test
 */
async function cleanupTestEnvironments() {
  try {
    // Create table client to clear data
    const tableClient = new AzureTableStorageClient();

    // Get all environments and delete them
    const allEnvironments = await tableClient.listEnvironmentsPaginated(TEST_TENANT_ID, 1, 1000); // Get all in one go

    if (allEnvironments.environments.length > 0) {
      // Delete each environment using the public deleteEnvironment method
      for (const env of allEnvironments.environments) {
        try {
          // Extract the environment ID from RowKey
          await tableClient.deleteEnvironment(TEST_TENANT_ID, env.EnvironmentId);
        } catch (deleteError) {
          console.warn(`Failed to delete environment ${env.EnvironmentId}:`, deleteError);
        }
      }
    }

    // Also clean up variables table if needed
    try {
      // Note: listVariablesPaginated takes string parameters, need to get all environments first
      for (const env of allEnvironments.environments) {
        const allVariables = await tableClient.listVariablesPaginated(TEST_TENANT_ID, env.EnvironmentId, undefined, 1, 1000);

        if (allVariables.variables.length > 0) {
          for (const variable of allVariables.variables) {
            try {
              // Parse the RowKey to extract scope and key
              const rowKey = variable.RowKey;
              const parts = rowKey.split(':');
              if (parts.length >= 2) {
                const scope = parts[0];
                const key = parts[1];
                await tableClient.deleteVariable(TEST_TENANT_ID, env.EnvironmentId, scope, key);
              } else {
                console.warn(`Invalid RowKey format for variable: ${rowKey}`);
              }
            } catch (deleteError) {
              console.warn(`Failed to delete variable ${variable.VarId}:`, deleteError);
            }
          }
        }
      }
    } catch (variableError) {
      console.warn("Failed to clean up variables table:", variableError);
    }
  } catch (error) {
    console.error("❌ Failed to cleanup test data:", error);
    // Don't throw - cleanup failures shouldn't break tests
  }
}


describe("Secrets Service Integration Tests (Real Azurite)", () => {
  beforeEach(async () => {
    // Clean up any existing test data before each test
    await cleanupTestEnvironments();
  });

  afterEach(async () => {
    // Clean up test data after each test
    await cleanupTestEnvironments();
  });

  describe("test", () => {
    it("should connect to Azurite", async () => {
      try {
        const tableClient = new AzureTableStorageClient();

        // This will test if we can connect to Azurite
        const response = await tableClient.listEnvironmentsPaginated("test", 1, 1);

        expect(response).toBeDefined();
        expect(response.environments).toBeInstanceOf(Array);
        expect(typeof response.total).toBe("number");

      } catch (error) {
        console.error("Azurite connection failed:", error);
        if (error instanceof Error) {
          console.error("Error details:", error.message);
          console.error("Error stack:", error.stack);
        }
        throw error;
      }
    }, 30000);

    it("should list environments from Azurite (empty initially)", async () => {
      // Arrange
      const requestParams: ListEnvironmentsRequestDto = {};

      // Act
      const response = await listEnvironments(requestParams);

      // Assert - Initially empty table
      expect(response).toBeDefined();
      expect(response.data).toBeInstanceOf(Array);
      expect(response.meta).toBeDefined();
      expect(response.meta.total).toBeGreaterThanOrEqual(0);
      expect(response.meta.perPage).toBe(10);
      expect(response.meta.page).toBe(1);
      expect(response.links).toBeDefined();
    });

    it("should create and then list environments", async () => {
      // Arrange - Create a test environment first
      const createRequest: CreateEnvironmentRequestDto = {
        name: "Test Environment Integration",
        description: "Created during integration test"
      };

      // Act - Create environment
      const createResponse = await createEnvironment(createRequest);

      // Act - List environments
      const listResponse = await listEnvironments({});

      // Assert
      expect(createResponse).toBeDefined();
      expect(createResponse.success).toBe(true);
      expect(createResponse.environmentId).toBeDefined();

      expect(listResponse).toBeDefined();
      expect(listResponse.data).toHaveLength(1);
      expect(listResponse.data[0]).toMatchObject({
        id: createResponse.environmentId,
        name: "Test Environment Integration",
        description: "Created during integration test",
      });
      expect(listResponse.data[0].createdAt).toBeDefined();
      expect(listResponse.meta.total).toBe(1);
    });

    it("should handle pagination correctly", async () => {
      // Arrange - Create multiple test environments
      const environmentsToCreate = [
        {
          name: "Test Env 1",
          description: "First test environment"
        },
        {
          name: "Test Env 2",
          description: "Second test environment"
        },
        {
          name: "Test Env 3",
          description: "Third test environment"
        },
      ];

      // Create all test environments
      for (const envData of environmentsToCreate) {
        await createEnvironment(envData);
      }

      // Act - Test pagination
      const page1Response = await listEnvironments({ page: 1 });

      // Assert
      expect(page1Response.data).toHaveLength(3);
      expect(page1Response.meta.total).toBe(3);
      expect(page1Response.meta.page).toBe(1);
      expect(page1Response.meta.perPage).toBe(10);

      // Verify all environments were created
      const environmentNames = page1Response.data.map(env => env.name);
      expect(environmentNames).toContain("Test Env 1");
      expect(environmentNames).toContain("Test Env 2");
      expect(environmentNames).toContain("Test Env 3");
    });

    it("should create and get a single environment", async () => {
      // Arrange
      const requestParams: CreateEnvironmentRequestDto = {
        name: "Test Environment",
        description: "Created during integration test"
      };

      // Create an environment
      const createdResponse = await createEnvironment(requestParams);

      // Get the created environment by id
      const response = await getEnvironment({ environmentId: createdResponse.environmentId });

      // Assert getEnvironment response
      expect(response).toBeDefined();
      expect(response.id).toBe(createdResponse.environmentId);
      expect(response.name).toBe("Test Environment");
      expect(response.description).toBe("Created during integration test");
      expect(typeof response.createdAt).toBeTypeOf("string");
    });

    it("should update a single environment", async () => {
      // Arrange
      const requestParams: CreateEnvironmentRequestDto = {
        name: "Test Environment",
        description: "Created during integration test"
      };

      // Create an environment
      const createdResponse = await createEnvironment(requestParams);

      // Update the environment
      const updatedResponse = await updateEnvironment({
        environmentId: createdResponse.environmentId,
        name: "Updated Test Environment",
        description: "Updated during integration test",
      });

      expect(updatedResponse).toBeDefined();
      expect(updatedResponse.id).toBe(createdResponse.environmentId);
      expect(updatedResponse.name).toBe("Updated Test Environment");
      expect(updatedResponse.description).toBe("Updated during integration test");
      expect(typeof updatedResponse.createdAt).toBeTypeOf("string");

      // Get the updated environment by id
      const response = await getEnvironment({ environmentId: createdResponse.environmentId });

      // Assert getEnvironment response
      expect(response).toBeDefined();
      expect(response.id).toBe(createdResponse.environmentId);
      expect(response.name).toBe("Updated Test Environment");
      expect(response.description).toBe("Updated during integration test");
      expect(typeof response.createdAt).toBeTypeOf("string");
    });

    it("should delete a single environment", async () => {
      // Arrange
      const requestParams: CreateEnvironmentRequestDto = {
        name: "Test Environment",
        description: "Created during integration test"
      };

      // Create an environment
      const createdResponse = await createEnvironment(requestParams);

      // Get the updated environment by id
      const deleteResponse = await deleteEnvironment({ environmentId: createdResponse.environmentId });

      // Assert getEnvironment response
      expect(deleteResponse).not.toBeDefined();

      // Try to get the updated environment by id
      try {
        await getEnvironment({ environmentId: createdResponse.environmentId });
      } catch (error) {
        // Expected to throw NotFound error
        expect(error).toBeDefined();
        expect((error as any).message).toBe("Environment not found");
      }
    });
  });
});
