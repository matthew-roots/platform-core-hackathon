import { Client, Connection } from "@temporalio/client";
import { secret } from "encore.dev/config";
import log from "encore.dev/log";

// Configuration from secrets
const TemporalHost = secret("TemporalHost");

let temporalClient: Client | null = null;
let temporalConnection: Connection | null = null;

/**
 * Get or create the Temporal client instance with persistent connection
 */
export async function getTemporalClient(): Promise<Client> {
  if (!temporalClient || !temporalConnection) {
    try {
      // Load Temporal connection values from secrets - these are REQUIRED
      const host = TemporalHost();

      if (!host) {
        throw new Error("TemporalHost secret is required but not configured");
      }

      // TODO: Make namespace dynamic based on organization instead of hardcoded value
      // For now using default namespace, but should be organization-specific in the future
      const namespace = "default";

      log.info("Creating new Temporal connection", { host, namespace });

      temporalConnection = await Connection.connect({
        address: host,
        tls: false,
      });

      temporalClient = new Client({
        connection: temporalConnection,
        namespace: namespace,
      });

      // Test the connection with a simple operation
      await temporalClient.workflowService.getSystemInfo({});

      log.info("Temporal client created and tested successfully");
    } catch (error) {
      // Clear both client and connection so next attempt will retry
      temporalClient = null;
      temporalConnection = null;
      log.error("Failed to create Temporal client", {
        error: (error as Error).message,
      });
      throw new Error("Failed to connect to Temporal server");
    }
  }

  return temporalClient;
}

/**
 * Check if the current client is still healthy
 */
export async function isClientHealthy(): Promise<boolean> {
  try {
    // Try to get/create a client first
    const client = await getTemporalClient();

    // Quick health check
    await client.workflowService.getSystemInfo({});
    return true;
  } catch {
    // Connection failed, clear it
    temporalClient = null;
    temporalConnection = null;
    return false;
  }
}

/**
 * Close the Temporal client connection
 */
export async function closeTemporalClient(): Promise<void> {
  if (temporalConnection) {
    await temporalConnection.close();
    log.info("Temporal connection closed");
  }
  temporalClient = null;
  temporalConnection = null;
}

/**
 * Get system information from Temporal server
 */
export async function getSystemInfo(): Promise<any> {
  const client = await getTemporalClient();
  return await client.workflowService.getSystemInfo({});
}
