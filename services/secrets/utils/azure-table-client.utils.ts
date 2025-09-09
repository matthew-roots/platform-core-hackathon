import { secret } from "encore.dev/config";
import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import fs from "fs/promises";
import path from "path";
import type {
  OrganizationEntity,
  EnvironmentEntity,
  EnvVariableEntity,
  WorkItemEntity,
  SecretExpirationEntity,
  LocalTableStorageConfig,
} from "../interfaces/azure-table.interfaces";

// Encore secrets for table storage configuration
// const azureStorageConnectionString = secret("ENVVARS_AZURE_STORAGE_CONNECTION_STRING"); // Will be used for Azure SDK
const localTableStoragePath = secret("ENVVARS_LOCAL_TABLE_STORAGE_PATH");

/**
 * Azure Table Storage client with local development mocking
 *
 * In production: Uses Azure Table Storage SDK
 * In local development: Uses JSON files for data persistence
 */
export class AzureTableStorageClient {
  private localConfig: LocalTableStorageConfig;
  private isLocalMode: boolean;

  constructor() {
    this.isLocalMode =
      process.env.NODE_ENV === "development" ||
      process.env.ENCORE_ENV === "local";

    // Note: Azure Storage connection string will be used when implementing Azure Table Storage SDK
    // const connectionString = azureStorageConnectionString() || "";

    this.localConfig = {
      enabled: this.isLocalMode,
      dataPath: localTableStoragePath() || "./local-data/table-storage",
    };

    if (this.isLocalMode) {
      log.info("Azure Table Storage running in local mock mode", {
        dataPath: this.localConfig.dataPath,
      });
      this.initializeLocalStorage();
    }
  }

  // Organization operations
  async createOrganization(
    entity: OrganizationEntity,
  ): Promise<OrganizationEntity> {
    if (this.isLocalMode) {
      return this.createLocalEntity("organizations", entity);
    }

    // TODO: Implement Azure Table Storage SDK calls
    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async getOrganization(orgId: string): Promise<OrganizationEntity | null> {
    if (this.isLocalMode) {
      return this.getLocalEntity("organizations", "ORG", orgId);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  // Environment operations
  async createEnvironment(
    entity: EnvironmentEntity,
  ): Promise<EnvironmentEntity> {
    if (this.isLocalMode) {
      return this.createLocalEntity("environments", entity);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async getEnvironment(
    orgId: string,
    envId: string,
  ): Promise<EnvironmentEntity | null> {
    if (this.isLocalMode) {
      return this.getLocalEntity("environments", orgId, envId);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async listEnvironments(orgId: string): Promise<EnvironmentEntity[]> {
    if (this.isLocalMode) {
      return this.listLocalEntitiesByPartition("environments", orgId);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  // Variable operations
  async upsertVariable(entity: EnvVariableEntity): Promise<EnvVariableEntity> {
    if (this.isLocalMode) {
      return this.upsertLocalEntity("variables", entity);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async getVariable(
    envId: string,
    scope: string,
    key: string,
  ): Promise<EnvVariableEntity | null> {
    const rowKey = `${scope}:${key}`;
    if (this.isLocalMode) {
      return this.getLocalEntity("variables", envId, rowKey);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async listVariablesByScope(
    envId: string,
    scope: string,
  ): Promise<EnvVariableEntity[]> {
    if (this.isLocalMode) {
      const variables =
        await this.listLocalEntitiesByPartition<EnvVariableEntity>(
          "variables",
          envId,
        );
      return variables.filter((v) => v.Scope === scope);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async deleteVariable(
    envId: string,
    scope: string,
    key: string,
  ): Promise<void> {
    const rowKey = `${scope}:${key}`;
    if (this.isLocalMode) {
      return this.deleteLocalEntity("variables", envId, rowKey);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  // Work item operations
  async createWorkItem(entity: WorkItemEntity): Promise<WorkItemEntity> {
    if (this.isLocalMode) {
      return this.createLocalEntity("workitems", entity);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async listWorkItemsByEnvironment(
    orgId: string,
    environmentId: string,
  ): Promise<WorkItemEntity[]> {
    if (this.isLocalMode) {
      const workItems = await this.listLocalEntitiesByPartition<WorkItemEntity>(
        "workitems",
        orgId,
      );
      return workItems.filter((wi) => wi.EnvironmentId === environmentId);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  // Secret expiration operations
  async createSecretExpiration(
    entity: SecretExpirationEntity,
  ): Promise<SecretExpirationEntity> {
    if (this.isLocalMode) {
      return this.createLocalEntity("secret-expirations", entity);
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async queryExpiredSecrets(
    currentTime: Date,
  ): Promise<SecretExpirationEntity[]> {
    if (this.isLocalMode) {
      const allSecrets =
        await this.listLocalEntitiesByPartition<SecretExpirationEntity>(
          "secret-expirations",
          "SECRET_EXPIRATION",
        );
      return allSecrets.filter(
        (secret) =>
          new Date(secret.ExpiresAt) <= currentTime && !secret.CleanedUp,
      );
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async markSecretCleaned(
    secretName: string,
    cleanupSuccess: boolean = true,
    errorMessage?: string,
  ): Promise<void> {
    if (this.isLocalMode) {
      const tablePath = path.join(
        this.localConfig.dataPath,
        "secret-expirations.json",
      );

      try {
        const data = JSON.parse(await fs.readFile(tablePath, "utf-8"));
        const secretIndex = data.findIndex(
          (item: SecretExpirationEntity) =>
            item.PartitionKey === "SECRET_EXPIRATION" &&
            item.RowKey === secretName,
        );

        if (secretIndex !== -1) {
          data[secretIndex].CleanedUp = cleanupSuccess;
          data[secretIndex].CleanupAttempts =
            (data[secretIndex].CleanupAttempts || 0) + 1;

          if (!cleanupSuccess && errorMessage) {
            data[secretIndex].LastCleanupError = errorMessage;
          }

          await fs.writeFile(tablePath, JSON.stringify(data, null, 2));

          log.debug("Secret expiration marked as cleaned", {
            secretName,
            success: cleanupSuccess,
          });
        }
      } catch (error) {
        const e = error as Error;
        log.error("Failed to mark secret as cleaned", {
          secretName,
          error: e.message,
        });
        throw APIError.internal("Failed to update secret status", e);
      }
      return;
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  async getSecretExpiration(
    secretName: string,
  ): Promise<SecretExpirationEntity | null> {
    if (this.isLocalMode) {
      return this.getLocalEntity(
        "secret-expirations",
        "SECRET_EXPIRATION",
        secretName,
      );
    }

    throw new Error(
      "Azure Table Storage not yet implemented - use local development mode",
    );
  }

  // Local storage implementation methods
  private async initializeLocalStorage(): Promise<void> {
    try {
      await fs.mkdir(this.localConfig.dataPath, { recursive: true });

      const tables = [
        "organizations",
        "environments",
        "variables",
        "workitems",
      ];
      for (const table of tables) {
        const tablePath = path.join(this.localConfig.dataPath, `${table}.json`);
        try {
          await fs.access(tablePath);
        } catch {
          await fs.writeFile(tablePath, JSON.stringify([], null, 2));
        }
      }

      log.debug("Local table storage initialized", {
        dataPath: this.localConfig.dataPath,
      });
    } catch (error) {
      const e = error as Error;
      log.error("Failed to initialize local table storage", {
        error: e.message,
      });
      throw APIError.internal("Local storage initialization failed", e);
    }
  }

  private async createLocalEntity<T>(table: string, entity: T): Promise<T> {
    try {
      const tablePath = path.join(this.localConfig.dataPath, `${table}.json`);
      const data = JSON.parse(await fs.readFile(tablePath, "utf-8"));

      data.push(entity);
      await fs.writeFile(tablePath, JSON.stringify(data, null, 2));

      log.debug("Local entity created", { table, entity });
      return entity;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to create local entity", { table, error: e.message });
      throw APIError.internal("Local storage operation failed", e);
    }
  }

  private async getLocalEntity<T>(
    table: string,
    partitionKey: string,
    rowKey: string,
  ): Promise<T | null> {
    try {
      const tablePath = path.join(this.localConfig.dataPath, `${table}.json`);
      const data = JSON.parse(await fs.readFile(tablePath, "utf-8"));

      const entity = data.find(
        (item: any) =>
          item.PartitionKey === partitionKey && item.RowKey === rowKey,
      );

      return entity || null;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to get local entity", {
        table,
        partitionKey,
        rowKey,
        error: e.message,
      });
      throw APIError.internal("Local storage operation failed", e);
    }
  }

  private async listLocalEntitiesByPartition<T>(
    table: string,
    partitionKey: string,
  ): Promise<T[]> {
    try {
      const tablePath = path.join(this.localConfig.dataPath, `${table}.json`);
      const data = JSON.parse(await fs.readFile(tablePath, "utf-8"));

      return data.filter((item: any) => item.PartitionKey === partitionKey);
    } catch (error) {
      const e = error as Error;
      log.error("Failed to list local entities", {
        table,
        partitionKey,
        error: e.message,
      });
      throw APIError.internal("Local storage operation failed", e);
    }
  }

  private async upsertLocalEntity<
    T extends { PartitionKey: string; RowKey: string },
  >(table: string, entity: T): Promise<T> {
    try {
      const tablePath = path.join(this.localConfig.dataPath, `${table}.json`);
      const data = JSON.parse(await fs.readFile(tablePath, "utf-8"));

      const existingIndex = data.findIndex(
        (item: any) =>
          item.PartitionKey === entity.PartitionKey &&
          item.RowKey === entity.RowKey,
      );

      if (existingIndex >= 0) {
        data[existingIndex] = entity;
      } else {
        data.push(entity);
      }

      await fs.writeFile(tablePath, JSON.stringify(data, null, 2));

      log.debug("Local entity upserted", { table, entity });
      return entity;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to upsert local entity", { table, error: e.message });
      throw APIError.internal("Local storage operation failed", e);
    }
  }

  private async deleteLocalEntity(
    table: string,
    partitionKey: string,
    rowKey: string,
  ): Promise<void> {
    try {
      const tablePath = path.join(this.localConfig.dataPath, `${table}.json`);
      const data = JSON.parse(await fs.readFile(tablePath, "utf-8"));

      const filteredData = data.filter(
        (item: any) =>
          !(item.PartitionKey === partitionKey && item.RowKey === rowKey),
      );

      await fs.writeFile(tablePath, JSON.stringify(filteredData, null, 2));

      log.debug("Local entity deleted", { table, partitionKey, rowKey });
    } catch (error) {
      const e = error as Error;
      log.error("Failed to delete local entity", {
        table,
        partitionKey,
        rowKey,
        error: e.message,
      });
      throw APIError.internal("Local storage operation failed", e);
    }
  }
}
