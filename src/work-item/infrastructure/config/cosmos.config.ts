import { CosmosClient } from "@azure/cosmos";
import { DefaultAzureCredential } from "@azure/identity";
import log from "encore.dev/log";
import https from "node:https";
import { appMeta } from "encore.dev";
import { secret } from "encore.dev/config";

// Environment configuration - dynamically detect local vs deployed environment
export const useLocalCosmos = false; //appMeta().environment.name === "local";

const cosmosEndpoint = secret("COSMOS_ENDPOINT");
const cosmosKey = secret("COSMOS_KEY");
const cosmosWorkItemDatabaseId = secret("COSMOS_WORK_ITEM_DATABASE_ID");

export interface CosmosConfig {
  client: CosmosClient;
  databaseId: string;
}

/**
 * Creates a Cosmos DB client based on environment configuration
 * - In development/local: Uses local emulator
 * - In production: Uses Azure Cosmos DB with managed identity
 */
export function createCosmosClient() {
  if (useLocalCosmos) {
    log.info("🔧 Using local Cosmos DB emulator");

    // Local emulator configuration with self-signed cert handling
    return new CosmosClient({
      endpoint: cosmosEndpoint(),
      key: cosmosKey(),
      connectionPolicy: {
        enableEndpointDiscovery: false,
      },
      // Allow insecure connections when using local emulator
      agent: new https.Agent({
        rejectUnauthorized: false,
      }),
    });
  }
  // Azure Cosmos DB with managed identity
  else {
    log.info("☁️ Using Azure Cosmos DB with managed identity");

    return new CosmosClient({
      endpoint: cosmosEndpoint(),
      aadCredentials: cosmosAadCredentials(),
    });
  }
}

function cosmosAadCredentials() {
  // This function is used to get the Azure AD credentials for Cosmos DB
  // It can be used in the future if we need to support more complex authentication scenarios
  return new DefaultAzureCredential();
}

/**
 * Gets the Cosmos configuration with caching
 */
let cachedConfig: CosmosConfig | null = null;
export function getCosmosConfig(): CosmosConfig {
  if (!cachedConfig) {
    cachedConfig = {
      client: createCosmosClient(),
      databaseId: cosmosWorkItemDatabaseId(),
    };
  }

  return cachedConfig;
}

export async function checkToken() {
  const credential = new DefaultAzureCredential();
  const tokenResponse = await credential.getToken(
    "https://cosmos.azure.com/.default",
  );
  return tokenResponse.token;
}
