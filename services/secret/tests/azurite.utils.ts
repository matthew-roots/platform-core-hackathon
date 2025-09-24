import { AzureTableStorageClient } from "../utils/azure-table-client.utils";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";

// Use a consistent organization ID for all tests
const TEST_ORGANIZATION_ID = TEST_UUIDS.ORGANIZATION_1;

/**
 * Clean up test data from Azurite tables before/after each test
 */
async function cleanupTestEnvironments(): Promise<string> {
  try {
    // Create table client to clear data
    const tableClient = new AzureTableStorageClient();

    // Get all environments and delete them
    const allEnvironments = await tableClient.listEnvironmentsPaginated(
      TEST_ORGANIZATION_ID,
      1,
      1000,
    ); // Get all in one go

    if (allEnvironments.environments.length > 0) {
      // Delete each environment using the public deleteEnvironment method
      for (const env of allEnvironments.environments) {
        try {
          // Extract the environment ID from RowKey
          await tableClient.deleteEnvironment(
            TEST_ORGANIZATION_ID,
            env.EnvironmentId,
          );
        } catch (deleteError) {
          console.warn(
            `Failed to delete environment ${env.EnvironmentId}:`,
            deleteError,
          );
        }
      }
    }

    // Also clean up variables table if needed
    try {
      // Note: listVariablesPaginated takes string parameters, need to get all environments first
      for (const env of allEnvironments.environments) {
        const allVariables = await tableClient.listVariablesPaginated(
          TEST_ORGANIZATION_ID,
          env.EnvironmentId,
          undefined,
          1,
          1000,
        );

        if (allVariables.variables.length > 0) {
          for (const variable of allVariables.variables) {
            try {
              // Parse the RowKey to extract scope and key
              const rowKey = variable.RowKey;
              const parts = rowKey.split(":");
              if (parts.length >= 2) {
                const scope = parts[0];
                const key = parts[1];
                await tableClient.deleteVariable(
                  TEST_ORGANIZATION_ID,
                  env.EnvironmentId,
                  scope,
                  key,
                );
              } else {
                console.warn(`Invalid RowKey format for variable: ${rowKey}`);
              }
            } catch (deleteError) {
              console.warn(
                `Failed to delete variable ${variable.VarId}:`,
                deleteError,
              );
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
  return TEST_ORGANIZATION_ID;
}

export { cleanupTestEnvironments };
