import { CronJob } from "encore.dev/cron";
import { api } from "encore.dev/api";
import log from "encore.dev/log";
import fs from "fs/promises";
import { AzureTableStorageClient } from "./utils/azure-table-client.utils";
import type { SecretExpirationEntity } from "./interfaces/azure-table.interfaces";

// Initialize table client for secret expiration operations
const tableClient = new AzureTableStorageClient();

/**
 * Cleanup endpoint for expired secrets
 * Queries database for expired secrets and performs cleanup
 */
export const cleanupExpiredSecrets = api(
  {
    expose: false, // Internal cron job endpoint
    method: "POST",
  },
  async (): Promise<{
    success: boolean;
    expiredCount: number;
    cleanedCount: number;
    failedCount: number;
    errors?: string[];
  }> => {
    const startTime = Date.now();
    log.info("Starting expired secrets cleanup job");

    try {
      const now = new Date();
      
      // Query all expired secrets that haven't been cleaned up yet
      const expiredSecrets = await tableClient.queryExpiredSecrets(now);
      
      if (expiredSecrets.length === 0) {
        log.debug("No expired secrets found for cleanup");
        return {
          success: true,
          expiredCount: 0,
          cleanedCount: 0,
          failedCount: 0,
        };
      }

      log.info("Found expired secrets for cleanup", {
        count: expiredSecrets.length,
        secrets: expiredSecrets.map(s => s.RowKey),
      });

      let cleanedCount = 0;
      let failedCount = 0;
      const errors: string[] = [];

      // Process each expired secret
      for (const secret of expiredSecrets) {
        try {
          await cleanupSingleSecret(secret);
          
          // Mark as successfully cleaned
          await tableClient.markSecretCleaned(secret.RowKey, true);
          cleanedCount++;
          
          log.debug("Successfully cleaned up secret", {
            secretName: secret.RowKey,
            workItemId: secret.WorkItemId,
          });
          
        } catch (cleanupError) {
          const errorMsg = cleanupError instanceof Error 
            ? cleanupError.message 
            : String(cleanupError);
          
          errors.push(`${secret.RowKey}: ${errorMsg}`);
          failedCount++;
          
          // Mark as failed cleanup with error details
          await tableClient.markSecretCleaned(secret.RowKey, false, errorMsg);
          
          log.error("Failed to cleanup individual secret", {
            secretName: secret.RowKey,
            workItemId: secret.WorkItemId,
            error: errorMsg,
            attempts: (secret.CleanupAttempts || 0) + 1,
          });
        }
      }

      const duration = Date.now() - startTime;
      const result = {
        success: failedCount === 0,
        expiredCount: expiredSecrets.length,
        cleanedCount,
        failedCount,
        ...(errors.length > 0 && { errors }),
      };

      log.info("Expired secrets cleanup job completed", {
        ...result,
        durationMs: duration,
      });

      return result;
      
    } catch (error) {
      const e = error as Error;
      const duration = Date.now() - startTime;
      
      log.error("Expired secrets cleanup job failed", {
        error: e.message,
        durationMs: duration,
      });
      
      throw error;
    }
  },
);

/**
 * Cleanup a single secret (handles both local and production modes)
 */
async function cleanupSingleSecret(secret: SecretExpirationEntity): Promise<void> {
  const isLocalMode = 
    process.env.NODE_ENV === "development" || 
    process.env.ENCORE_ENV === "local";

  if (isLocalMode && secret.SecretPath) {
    // Local mode: delete the JSON file
    try {
      await fs.unlink(secret.SecretPath);
      log.debug("Deleted local secret file", {
        secretName: secret.RowKey,
        path: secret.SecretPath,
      });
    } catch (error) {
      // If file doesn't exist, consider it already cleaned
      const e = error as NodeJS.ErrnoException;
      if (e.code === 'ENOENT') {
        log.debug("Local secret file already deleted", {
          secretName: secret.RowKey,
          path: secret.SecretPath,
        });
        return;
      }
      throw error;
    }
  } else {
    // Production mode: delete Kubernetes secret via API
    await deleteKubernetesSecret(secret.RowKey, secret.OrganizationId);
  }
}

/**
 * Delete Kubernetes secret via API (production implementation)
 */
async function deleteKubernetesSecret(
  secretName: string, 
  organizationId?: string
): Promise<void> {
  // TODO: Implement Kubernetes API calls when production K8s integration is ready
  log.debug("Kubernetes secret cleanup not yet implemented", {
    secretName,
    organizationId,
  });
  
  // For now, just log the action (will be implemented with K8s SDK)
  log.info("Would delete Kubernetes secret", {
    secretName,
    organizationId,
    namespace: "workflow-runners", // From K8sSecretsManager config
  });
  
  // Simulate successful cleanup for development
  await new Promise(resolve => setTimeout(resolve, 100));
}

/**
 * CronJob to cleanup expired workflow secrets
 * Runs every 15 minutes to ensure timely cleanup
 */
export const secretCleanupJob = new CronJob("secret-cleanup", {
  title: "Clean up expired workflow secrets",
  every: "15m", // Run every 15 minutes
  endpoint: cleanupExpiredSecrets,
});
