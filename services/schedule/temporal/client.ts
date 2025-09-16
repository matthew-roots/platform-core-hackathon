import { Client, Connection } from "@temporalio/client";
import { secret } from "encore.dev/config";
import log from "encore.dev/log";

// Configuration from secrets
const TemporalHost = secret("TemporalHost");
const TemporalNamespace = secret("TemporalNamespace");

let temporalClient: Client | null = null;
let temporalConnection: Connection | null = null;

/**
 * Get or create the Temporal client instance with persistent connection
 */
export async function getTemporalClient(): Promise<Client> {
  if (!temporalClient || !temporalConnection) {
    try {
      // Load Temporal connection values from secrets with fallbacks
      let host: string;
      let namespace: string;

      try {
        host = TemporalHost();
        namespace = TemporalNamespace();
      } catch (secretError) {
        log.warn("Failed to read Temporal secrets, using defaults", {
          error:
            secretError instanceof Error
              ? secretError.message
              : "Unknown error",
        });
        host = "localhost:7233";
        namespace = "default";
      }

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
  if (!temporalClient) {
    return false;
  }

  try {
    // Quick health check
    await temporalClient.workflowService.getSystemInfo({});
    return true;
  } catch {
    // Connection is stale, clear it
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
