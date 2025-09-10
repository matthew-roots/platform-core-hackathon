import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import { APIError, ErrCode } from "encore.dev/api";
import { TableClient, TableEntity, odata } from "@azure/data-tables";
import type {
  OrganizationEntity,
  EnvironmentEntity,
  EnvVariableEntity,
  WorkItemEntity,
  SecretExpirationEntity,
} from "../interfaces/azure-table.interfaces";

// Encore secrets for table storage configuration
const azureStorageConnectionString = secret(
  "SECRETSVC_AZURE_STORAGE_CONNECTION_STRING",
);

/**
 * Azure Table Storage client using @azure/data-tables SDK
 *
 * Connection string is configured via SECRETSVC_AZURE_STORAGE_CONNECTION_STRING secret:
 * - Local development: Use Azurite connection string in secrets.local.cue
 * - Production: Use Azure Table Storage connection string via Encore Cloud
 */
export class AzureTableStorageClient {
  private organizationsTable: TableClient;
  private environmentsTable: TableClient;
  private variablesTable: TableClient;
  private workItemsTable: TableClient;
  private secretExpirationTable: TableClient;

  constructor() {
    // Use connection string from secrets configuration
    const connectionString = azureStorageConnectionString();

    // Get environment metadata to determine if we're in local development
    const environment = appMeta().environment;
    const isLocalDevelopment =
      environment.type === "development" && environment.cloud === "local";

    // Client options - only allow insecure connections for local development (Azurite)
    const clientOptions = {
      allowInsecureConnection: isLocalDevelopment, // Required for HTTP connections to Azurite in local dev
    };

    // Initialize table clients using fromConnectionString method
    this.organizationsTable = TableClient.fromConnectionString(
      connectionString,
      "organizations",
      clientOptions,
    );
    this.environmentsTable = TableClient.fromConnectionString(
      connectionString,
      "environments",
      clientOptions,
    );
    this.variablesTable = TableClient.fromConnectionString(
      connectionString,
      "variables",
      clientOptions,
    );
    this.workItemsTable = TableClient.fromConnectionString(
      connectionString,
      "workitems",
      clientOptions,
    );
    this.secretExpirationTable = TableClient.fromConnectionString(
      connectionString,
      "secretexpiration",
      clientOptions,
    );

    // Initialize tables (create if they don't exist)
    this.initializeTables();
  }

  /**
   * Initialize Azure Table Storage tables
   */
  private async initializeTables(): Promise<void> {
    try {
      // Create tables if they don't exist
      await Promise.all([
        this.organizationsTable.createTable(),
        this.environmentsTable.createTable(),
        this.variablesTable.createTable(),
        this.workItemsTable.createTable(),
        this.secretExpirationTable.createTable(),
      ]);

      log.info("Azure Table Storage tables initialized successfully");
    } catch (error: any) {
      // Tables might already exist, which is fine
      if (error?.statusCode !== 409) {
        log.error("Error initializing Azure Table Storage tables", {
          error: error.message,
        });
      }
    }
  }

  // Organization operations
  async createOrganization(
    entity: OrganizationEntity,
  ): Promise<OrganizationEntity> {
    try {
      const tableEntity: TableEntity<OrganizationEntity> = {
        partitionKey: entity.PartitionKey,
        rowKey: entity.RowKey,
        ...entity,
      };

      await this.organizationsTable.createEntity(tableEntity);

      log.info("Organization created successfully", {
        orgId: entity.RowKey,
        name: entity.Name,
      });

      return entity;
    } catch (error: any) {
      log.error("Error creating organization", {
        orgId: entity.RowKey,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to create organization: ${error.message}`,
      );
    }
  }

  async getOrganization(orgId: string): Promise<OrganizationEntity | null> {
    try {
      const entity =
        await this.organizationsTable.getEntity<OrganizationEntity>(
          "ORG",
          orgId,
        );

      return {
        PartitionKey: "ORG",
        RowKey: entity.rowKey as string,
        Name: entity.Name as string,
        EncryptionKeyRef: entity.EncryptionKeyRef as string,
        CreatedAt: entity.CreatedAt as Date,
      };
    } catch (error: any) {
      if (error?.statusCode === 404) {
        return null;
      }

      log.error("Error getting organization", {
        orgId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to get organization: ${error.message}`,
      );
    }
  }

  // Environment operations
  async createEnvironment(
    entity: EnvironmentEntity,
  ): Promise<EnvironmentEntity> {
    try {
      const tableEntity: TableEntity<EnvironmentEntity> = {
        partitionKey: entity.PartitionKey,
        rowKey: entity.RowKey,
        ...entity,
      };

      await this.environmentsTable.createEntity(tableEntity);

      log.info("Environment created successfully", {
        orgId: entity.PartitionKey,
        envId: entity.RowKey,
        name: entity.Name,
      });

      return entity;
    } catch (error: any) {
      log.error("Error creating environment", {
        orgId: entity.PartitionKey,
        envId: entity.RowKey,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to create environment: ${error.message}`,
      );
    }
  }

  async getEnvironment(envId: string): Promise<EnvironmentEntity | null> {
    try {
      const entity = await this.environmentsTable.getEntity<EnvironmentEntity>(
        "ENV", // Use "ENV" as partition key since we no longer partition by organization
        envId,
      );

      return {
        PartitionKey: entity.partitionKey as string,
        RowKey: entity.rowKey as string,
        Name: entity.Name as string,
        Description: entity.Description as string | undefined,
        CreatedBy: entity.CreatedBy as string,
        CreatedAt: entity.CreatedAt as Date,
      };
    } catch (error: any) {
      if (error?.statusCode === 404) {
        return null;
      }

      log.error("Error getting environment", {
        envId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to get environment: ${error.message}`,
      );
    }
  }

  async listEnvironments(): Promise<EnvironmentEntity[]> {
    try {
      const entities = this.environmentsTable.listEntities<EnvironmentEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${"ENV"}`, // Use "ENV" as partition key since we no longer partition by organization
        },
      });

      const environments: EnvironmentEntity[] = [];
      for await (const entity of entities) {
        environments.push({
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
          Name: entity.Name as string,
          Description: entity.Description as string | undefined,
          CreatedBy: entity.CreatedBy as string,
          CreatedAt: entity.CreatedAt as Date,
        });
      }

      return environments;
    } catch (error: any) {
      log.error("Error listing environments", {
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to list environments: ${error.message}`,
      );
    }
  }

  // Variable operations
  async upsertVariable(entity: EnvVariableEntity): Promise<EnvVariableEntity> {
    try {
      const tableEntity: TableEntity<EnvVariableEntity> = {
        partitionKey: entity.PartitionKey,
        rowKey: entity.RowKey,
        ...entity,
      };

      await this.variablesTable.upsertEntity(tableEntity);

      log.info("Variable upserted successfully", {
        envId: entity.PartitionKey,
        rowKey: entity.RowKey,
        scope: entity.Scope,
      });

      return entity;
    } catch (error: any) {
      log.error("Error upserting variable", {
        envId: entity.PartitionKey,
        rowKey: entity.RowKey,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to upsert variable: ${error.message}`,
      );
    }
  }

  async getVariable(
    envId: string,
    scope: string,
    key: string,
  ): Promise<EnvVariableEntity | null> {
    try {
      const rowKey = `${scope}:${key}`;
      const entity = await this.variablesTable.getEntity<EnvVariableEntity>(
        envId,
        rowKey,
      );

      return {
        PartitionKey: entity.partitionKey as string,
        RowKey: entity.rowKey as string,
        Scope: entity.Scope as "workspace" | "agent" | "flow",
        WorkspaceId: entity.WorkspaceId as string | undefined,
        AgentId: entity.AgentId as string | undefined,
        FlowId: entity.FlowId as string | undefined,
        ValueEnc: entity.ValueEnc as string,
        Nonce: entity.Nonce as string,
        Version: entity.Version as number,
        CreatedBy: entity.CreatedBy as string,
        CreatedAt: entity.CreatedAt as Date,
        UpdatedAt: entity.UpdatedAt as Date | undefined,
      };
    } catch (error: any) {
      if (error?.statusCode === 404) {
        return null;
      }

      log.error("Error getting variable", {
        envId,
        scope,
        key,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to get variable: ${error.message}`,
      );
    }
  }

  async listVariablesByScope(
    envId: string,
    scope: string,
  ): Promise<EnvVariableEntity[]> {
    try {
      const entities = this.variablesTable.listEntities<EnvVariableEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${envId} and Scope eq ${scope}`,
        },
      });

      const variables: EnvVariableEntity[] = [];
      for await (const entity of entities) {
        variables.push({
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
          Scope: entity.Scope as "workspace" | "agent" | "flow",
          WorkspaceId: entity.WorkspaceId as string | undefined,
          AgentId: entity.AgentId as string | undefined,
          FlowId: entity.FlowId as string | undefined,
          ValueEnc: entity.ValueEnc as string,
          Nonce: entity.Nonce as string,
          Version: entity.Version as number,
          CreatedBy: entity.CreatedBy as string,
          CreatedAt: entity.CreatedAt as Date,
          UpdatedAt: entity.UpdatedAt as Date | undefined,
        });
      }

      return variables;
    } catch (error: any) {
      log.error("Error listing variables by scope", {
        envId,
        scope,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to list variables: ${error.message}`,
      );
    }
  }

  async deleteVariable(
    envId: string,
    scope: string,
    key: string,
  ): Promise<void> {
    try {
      const rowKey = `${scope}:${key}`;
      await this.variablesTable.deleteEntity(envId, rowKey);

      log.info("Variable deleted successfully", {
        envId,
        scope,
        key,
      });
    } catch (error: any) {
      if (error?.statusCode === 404) {
        // Variable doesn't exist, which is fine for delete operation
        return;
      }

      log.error("Error deleting variable", {
        envId,
        scope,
        key,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to delete variable: ${error.message}`,
      );
    }
  }

  // Work item operations
  async createWorkItem(entity: WorkItemEntity): Promise<WorkItemEntity> {
    try {
      const tableEntity: TableEntity<WorkItemEntity> = {
        partitionKey: entity.PartitionKey,
        rowKey: entity.RowKey,
        ...entity,
      };

      await this.workItemsTable.createEntity(tableEntity);

      log.info("Work item created successfully", {
        orgId: entity.PartitionKey,
        workItemId: entity.RowKey,
        flowId: entity.FlowId,
      });

      return entity;
    } catch (error: any) {
      log.error("Error creating work item", {
        orgId: entity.PartitionKey,
        workItemId: entity.RowKey,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to create work item: ${error.message}`,
      );
    }
  }

  async listWorkItemsByEnvironment(
    orgId: string,
    environmentId: string,
  ): Promise<WorkItemEntity[]> {
    try {
      const entities = this.workItemsTable.listEntities<WorkItemEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${orgId} and EnvironmentId eq ${environmentId}`,
        },
      });

      const workItems: WorkItemEntity[] = [];
      for await (const entity of entities) {
        workItems.push({
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
          FlowId: entity.FlowId as string,
          AgentId: entity.AgentId as string,
          EnvironmentId: entity.EnvironmentId as string,
          Status: entity.Status as string,
          CreatedBy: entity.CreatedBy as string,
          CreatedAt: entity.CreatedAt as Date,
        });
      }

      return workItems;
    } catch (error: any) {
      log.error("Error listing work items by environment", {
        orgId,
        environmentId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to list work items: ${error.message}`,
      );
    }
  }

  // Secret expiration operations
  async createSecretExpiration(
    entity: SecretExpirationEntity,
  ): Promise<SecretExpirationEntity> {
    try {
      const tableEntity: TableEntity<SecretExpirationEntity> = {
        partitionKey: entity.PartitionKey,
        rowKey: entity.RowKey,
        ...entity,
      };

      await this.secretExpirationTable.createEntity(tableEntity);

      log.info("Secret expiration created successfully", {
        secretName: entity.RowKey,
        expiresAt: entity.ExpiresAt,
        workItemId: entity.WorkItemId,
      });

      return entity;
    } catch (error: any) {
      log.error("Error creating secret expiration", {
        secretName: entity.RowKey,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to create secret expiration: ${error.message}`,
      );
    }
  }

  async queryExpiredSecrets(
    currentTime: Date,
  ): Promise<SecretExpirationEntity[]> {
    try {
      const entities =
        this.secretExpirationTable.listEntities<SecretExpirationEntity>({
          queryOptions: {
            filter: odata`PartitionKey eq 'SECRET_EXPIRATION' and ExpiresAt le datetime'${currentTime.toISOString()}' and (CleanedUp eq false or CleanedUp eq null)`,
          },
        });

      const expiredSecrets: SecretExpirationEntity[] = [];
      for await (const entity of entities) {
        expiredSecrets.push({
          PartitionKey: "SECRET_EXPIRATION",
          RowKey: entity.rowKey as string,
          ExpiresAt: entity.ExpiresAt as Date,
          WorkItemId: entity.WorkItemId as string,
          SecretPath: entity.SecretPath as string | undefined,
          OrganizationId: entity.OrganizationId as string | undefined,
          EnvironmentId: entity.EnvironmentId as string | undefined,
          CreatedAt: entity.CreatedAt as Date,
          CleanedUp: entity.CleanedUp as boolean | undefined,
          CleanupAttempts: entity.CleanupAttempts as number | undefined,
          LastCleanupError: entity.LastCleanupError as string | undefined,
        });
      }

      return expiredSecrets;
    } catch (error: any) {
      log.error("Error querying expired secrets", {
        currentTime: currentTime.toISOString(),
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to query expired secrets: ${error.message}`,
      );
    }
  }

  async markSecretCleaned(
    secretName: string,
    cleanupSuccess: boolean = true,
    errorMessage?: string,
  ): Promise<void> {
    try {
      // Get the existing entity to update it
      const existingEntity =
        await this.secretExpirationTable.getEntity<SecretExpirationEntity>(
          "SECRET_EXPIRATION",
          secretName,
        );

      // Update the entity with cleanup information
      const updatedEntity = {
        ...existingEntity,
        partitionKey: "SECRET_EXPIRATION",
        rowKey: secretName,
        CleanedUp: cleanupSuccess,
        CleanupAttempts: ((existingEntity.CleanupAttempts as number) || 0) + 1,
        LastCleanupError:
          !cleanupSuccess && errorMessage ? errorMessage : undefined,
      };

      await this.secretExpirationTable.updateEntity(updatedEntity);

      log.info("Secret expiration marked as cleaned", {
        secretName,
        success: cleanupSuccess,
        attempts: updatedEntity.CleanupAttempts,
      });
    } catch (error: any) {
      if (error?.statusCode === 404) {
        log.warn("Secret expiration not found for cleanup marking", {
          secretName,
        });
        return;
      }

      log.error("Failed to mark secret as cleaned", {
        secretName,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to update secret status: ${error.message}`,
      );
    }
  }

  async getSecretExpiration(
    secretName: string,
  ): Promise<SecretExpirationEntity | null> {
    try {
      const entity =
        await this.secretExpirationTable.getEntity<SecretExpirationEntity>(
          "SECRET_EXPIRATION",
          secretName,
        );

      return {
        PartitionKey: "SECRET_EXPIRATION",
        RowKey: entity.RowKey as string,
        ExpiresAt: entity.ExpiresAt as Date,
        WorkItemId: entity.WorkItemId as string,
        SecretPath: entity.SecretPath as string | undefined,
        OrganizationId: entity.OrganizationId as string | undefined,
        EnvironmentId: entity.EnvironmentId as string | undefined,
        CreatedAt: entity.CreatedAt as Date,
        CleanedUp: entity.CleanedUp as boolean | undefined,
        CleanupAttempts: entity.CleanupAttempts as number | undefined,
        LastCleanupError: entity.LastCleanupError as string | undefined,
      };
    } catch (error: any) {
      if (error?.statusCode === 404) {
        return null;
      }

      log.error("Error getting secret expiration", {
        secretName,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to get secret expiration: ${error.message}`,
      );
    }
  }
}
