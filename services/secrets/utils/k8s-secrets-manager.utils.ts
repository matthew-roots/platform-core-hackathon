import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import fs from "fs/promises";
import path from "path";
import type {
  K8sSecretManifest,
  K8sSecretsConfig,
  WorkflowSecretInjection,
  LocalK8sSecretsConfig,
} from "../interfaces/k8s-secrets.interfaces";
import type { SecretExpirationEntity } from "../interfaces/azure-table.interfaces";
import { AzureTableStorageClient } from "./azure-table-client.utils";

// Encore secrets for K8s configuration
const k8sWorkflowNamespace = secret("SECRETSVC_K8S_WORKFLOW_NAMESPACE");
const localK8sSecretsPath = secret("SECRETSVC_LOCAL_K8S_SECRETS_PATH");

/**
 * Kubernetes Secrets Manager with local development mocking
 *
 * In production: Uses Kubernetes API to create/manage secrets
 * In local development: Uses JSON files to simulate secret injection
 */
export class K8sSecretsManager {
  private config: K8sSecretsConfig;
  private localConfig: LocalK8sSecretsConfig;
  private isLocalMode: boolean;
  private tableClient: AzureTableStorageClient;

  constructor() {
    // Get environment metadata to determine if we're in local development
    const environment = appMeta().environment;
    this.isLocalMode =
      environment.type === "development" && environment.cloud === "local";

    this.config = {
      namespace: k8sWorkflowNamespace() || "workflow-runners",
      secretTTL: "1h",
      mockMode: this.isLocalMode,
    };

    this.localConfig = {
      enabled: this.isLocalMode,
      secretsPath: localK8sSecretsPath() || "./local-data/k8s-secrets",
      mockSecrets: {},
    };

    // Initialize table client for expiration tracking
    this.tableClient = new AzureTableStorageClient();

    if (this.isLocalMode) {
      log.info("K8s Secrets Manager running in local mock mode", {
        secretsPath: this.localConfig.secretsPath,
      });
      this.initializeLocalSecrets();
    }
  }

  /**
   * Inject variables as Kubernetes secret for workflow execution
   */
  async injectWorkflowSecrets(
    injection: WorkflowSecretInjection,
  ): Promise<string> {
    const secretName = `workflow-${injection.workItemId}`;

    if (this.isLocalMode) {
      return this.injectLocalSecrets(secretName, injection);
    }

    // TODO: Implement Kubernetes API calls for production
    // When implementing production K8s API:
    // 1. Create K8s secret via Kubernetes API
    // 2. Track expiration in database (same as local mode but without SecretPath)
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour TTL
    const expirationEntity: SecretExpirationEntity = {
      PartitionKey: "SECRET_EXPIRATION",
      RowKey: secretName,
      ExpiresAt: expiresAt,
      WorkItemId: injection.workItemId,
      EnvironmentId: injection.environmentId,
      CreatedAt: new Date(),
      CleanedUp: false,
      CleanupAttempts: 0,
    };

    // Store expiration tracking even for TODO implementation
    await this.tableClient.createSecretExpiration(expirationEntity);

    throw new Error(
      "Kubernetes API not yet implemented - use local development mode",
    );
  }

  /**
   * Cleanup workflow secrets after execution
   */
  async cleanupWorkflowSecrets(workItemId: string): Promise<void> {
    const secretName = `workflow-${workItemId}`;

    if (this.isLocalMode) {
      return this.cleanupLocalSecrets(secretName);
    }

    // TODO: Implement Kubernetes API calls
    throw new Error(
      "Kubernetes API not yet implemented - use local development mode",
    );
  }

  /**
   * List active workflow secrets (for debugging/monitoring)
   */
  async listWorkflowSecrets(): Promise<string[]> {
    if (this.isLocalMode) {
      return this.listLocalSecrets();
    }

    // TODO: Implement Kubernetes API calls
    throw new Error(
      "Kubernetes API not yet implemented - use local development mode",
    );
  }

  /**
   * Get secret data for a specific workflow (for debugging)
   */
  async getWorkflowSecretData(
    workItemId: string,
  ): Promise<Record<string, string> | null> {
    const secretName = `workflow-${workItemId}`;

    if (this.isLocalMode) {
      return this.getLocalSecretData(secretName);
    }

    // TODO: Implement Kubernetes API calls
    throw new Error(
      "Kubernetes API not yet implemented - use local development mode",
    );
  }

  // Local secrets implementation methods
  private async initializeLocalSecrets(): Promise<void> {
    try {
      await fs.mkdir(this.localConfig.secretsPath, { recursive: true });

      // Create metadata file for tracking active secrets
      const metadataPath = path.join(
        this.localConfig.secretsPath,
        "metadata.json",
      );
      try {
        await fs.access(metadataPath);
      } catch {
        await fs.writeFile(
          metadataPath,
          JSON.stringify({ activeSecrets: [] }, null, 2),
        );
      }

      log.debug("Local K8s secrets initialized", {
        secretsPath: this.localConfig.secretsPath,
      });
    } catch (error) {
      const e = error as Error;
      log.error("Failed to initialize local K8s secrets", { error: e.message });
      throw APIError.internal("Local K8s secrets initialization failed", e);
    }
  }

  private async injectLocalSecrets(
    secretName: string,
    injection: WorkflowSecretInjection,
  ): Promise<string> {
    try {
      // Create the secret manifest (for debugging/visibility)
      const manifest: K8sSecretManifest = {
        apiVersion: "v1",
        kind: "Secret",
        metadata: {
          name: secretName,
          namespace: this.config.namespace,
          labels: {
            app: "platform-core",
            component: "secrets",
            workItemId: injection.workItemId,
            environmentId: injection.environmentId,
          },
        },
        type: "Opaque",
        stringData: injection.variables, // Use stringData for local development (no base64 encoding)
      };

      // Save the secret manifest to local file system
      const secretPath = path.join(
        this.localConfig.secretsPath,
        `${secretName}.json`,
      );
      await fs.writeFile(secretPath, JSON.stringify(manifest, null, 2));

      // Update metadata to track active secrets
      await this.addToActiveSecrets(secretName);

      // Track secret expiration in database (replaces setTimeout for persistence)
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour TTL
      const expirationEntity: SecretExpirationEntity = {
        PartitionKey: "SECRET_EXPIRATION",
        RowKey: secretName,
        ExpiresAt: expiresAt,
        WorkItemId: injection.workItemId,
        SecretPath: secretPath, // Local file path for cleanup
        EnvironmentId: injection.environmentId,
        CreatedAt: new Date(),
        CleanedUp: false,
        CleanupAttempts: 0,
      };

      await this.tableClient.createSecretExpiration(expirationEntity);

      log.info("Local workflow secrets injected", {
        secretName,
        workItemId: injection.workItemId,
        variableCount: Object.keys(injection.variables).length,
      });

      return secretName;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to inject local secrets", {
        secretName,
        error: e.message,
      });
      throw APIError.internal("Local secret injection failed", e);
    }
  }

  private async cleanupLocalSecrets(secretName: string): Promise<void> {
    try {
      const secretPath = path.join(
        this.localConfig.secretsPath,
        `${secretName}.json`,
      );

      try {
        await fs.unlink(secretPath);
      } catch {
        // Secret may have already been cleaned up
      }

      await this.removeFromActiveSecrets(secretName);

      log.debug("Local secret cleaned up", { secretName });
    } catch (error) {
      const e = error as Error;
      log.error("Failed to cleanup local secret", {
        secretName,
        error: e.message,
      });
      throw APIError.internal("Local secret cleanup failed", e);
    }
  }

  private async listLocalSecrets(): Promise<string[]> {
    try {
      const metadataPath = path.join(
        this.localConfig.secretsPath,
        "metadata.json",
      );
      const metadata = JSON.parse(await fs.readFile(metadataPath, "utf-8"));
      return metadata.activeSecrets || [];
    } catch (error) {
      const e = error as Error;
      log.error("Failed to list local secrets", { error: e.message });
      return [];
    }
  }

  private async getLocalSecretData(
    secretName: string,
  ): Promise<Record<string, string> | null> {
    try {
      const secretPath = path.join(
        this.localConfig.secretsPath,
        `${secretName}.json`,
      );
      const manifest = JSON.parse(await fs.readFile(secretPath, "utf-8"));
      return manifest.stringData || null;
    } catch {
      return null;
    }
  }

  private async addToActiveSecrets(secretName: string): Promise<void> {
    try {
      const metadataPath = path.join(
        this.localConfig.secretsPath,
        "metadata.json",
      );
      const metadata = JSON.parse(await fs.readFile(metadataPath, "utf-8"));

      if (!metadata.activeSecrets.includes(secretName)) {
        metadata.activeSecrets.push(secretName);
        await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));
      }
    } catch (error) {
      log.error("Failed to update active secrets metadata", {
        secretName,
        error,
      });
    }
  }

  private async removeFromActiveSecrets(secretName: string): Promise<void> {
    try {
      const metadataPath = path.join(
        this.localConfig.secretsPath,
        "metadata.json",
      );
      const metadata = JSON.parse(await fs.readFile(metadataPath, "utf-8"));

      metadata.activeSecrets = metadata.activeSecrets.filter(
        (name: string) => name !== secretName,
      );
      await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));
    } catch (error) {
      log.error("Failed to update active secrets metadata", {
        secretName,
        error,
      });
    }
  }
}
