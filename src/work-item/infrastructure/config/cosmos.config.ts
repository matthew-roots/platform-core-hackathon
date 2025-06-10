import { CosmosClient, CosmosDbDiagnosticLevel } from '@azure/cosmos';
import { DefaultAzureCredential, TokenCredential } from '@azure/identity';
import { secret } from "encore.dev/config";
import https from "node:https";
import 'dotenv/config'
// Secrets for Azure Cosmos DB configuration
// const cosmosEndpoint = secret("COSMOS_ENDPOINT");
// const cosmosConnectionString = secret("COSMOS_CONNECTION_STRING");
// const cosmosDatabase = secret("COSMOS_DATABASE");

// Environment configuration
const useLocalCosmos = process.env.ENVIRONMENT === 'development' || process.env.ENVIRONMENT === 'local';
console.log(`Using Cosmos DB configuration: ${useLocalCosmos ? 'Local Emulator' : 'Azure Cosmos DB'}`);
export interface CosmosConfig {
  client: CosmosClient;
  databaseId: string;
}

/**
 * Creates a Cosmos DB client based on environment configuration
 * - In development/local: Uses local emulator
 * - In production: Uses Azure Cosmos DB with managed identity
 */
export function createCosmosConfig(): CosmosConfig {
  if (useLocalCosmos) {
    console.log('🔧 Using local Cosmos DB emulator');
    
    // Local emulator configuration
    const client = new CosmosClient({
      connectionString: "AccountEndpoint=https://localhost:8081/;AccountKey=C2y6yDjf5/R+ob0N8A7Cgv30VRDJIWEHLM+4QDU5DE2nQ9nDuVTqobD4b8mGGyPMbIZnqyMsEcaGQy67XIw/Jw==",
      // Dev-only — bypass the self-signed cert the emulator issues
      agent: new https.Agent({ rejectUnauthorized: false })
    });

    return {
      client,
      databaseId: 'WorkItemManager'
    };
  } else {
    console.log('☁️ Using Azure Cosmos DB with managed identity');
    
    // Azure Cosmos DB with managed identity
    const endpoint = "https://e2dplfrmcosmosdb.documents.azure.com:443/";
    const databaseId = "WorkItemManager";
    
    if (!endpoint) {
      throw new Error('COSMOS_ENDPOINT secret is required for Azure Cosmos DB');
    }
    
    if (!databaseId) {
      throw new Error('COSMOS_DATABASE secret is required for Azure Cosmos DB');
    }

    // Try connection string first (for cases where managed identity isn't available)
    const connectionString = false
    
    let client: CosmosClient;
    
    if (connectionString) {
      console.log('🔑 Using connection string authentication');
      client = new CosmosClient({
        connectionString
      });
    } else {
      console.log('🆔 Using managed identity authentication');
      // Use managed identity for authentication
      const credential: TokenCredential = new DefaultAzureCredential();
      client = new CosmosClient({
        endpoint,
        aadCredentials: credential
      });
    }

    return {
      client,
      databaseId
    };
  }
}

/**
 * Gets the Cosmos configuration with caching
 */
let cachedConfig: CosmosConfig | null = null;


export function getCosmosConfig(): CosmosConfig {  
  if (!cachedConfig) {
    cachedConfig = createCosmosConfig();
  }
  return cachedConfig;
}


export async function checkToken() {
  const credential = new DefaultAzureCredential();
  const tokenResponse = await credential.getToken("https://cosmos.azure.com/.default");
  return tokenResponse.token;
}