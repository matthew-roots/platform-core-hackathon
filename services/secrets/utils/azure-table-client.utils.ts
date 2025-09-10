import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import { APIError, ErrCode } from "encore.dev/api";
import { TableClient, TableEntity, odata } from "@azure/data-tables";
import type {
  EnvironmentEntity,
  EnvVariableEntity,
  WorkItemEntity,
} from "../interfaces/azure-table.interfaces";
import { EnvVariableScope } from "../interfaces/variable-resolution.interfaces";
import { IdGenerator } from "./id-generator.utils";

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
  private environmentsTable: TableClient;
  private variablesTable: TableClient;
  private workItemsTable: TableClient;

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
        this.environmentsTable.createTable(),
        this.variablesTable.createTable(),
        this.workItemsTable.createTable(),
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

  // ID Generation utilities

  /**
   * Create environment with auto-generated UUID v7 if no ID provided
   */
  async createEnvironmentWithId(
    entity: Omit<EnvironmentEntity, "RowKey"> & { RowKey?: string },
  ): Promise<EnvironmentEntity> {
    const environmentWithId: EnvironmentEntity = {
      ...entity,
      RowKey: entity.RowKey || IdGenerator.generateEnvironmentId(),
    };
    return this.createEnvironment(environmentWithId);
  }

  /**
   * Create work item with auto-generated UUID v7 if no ID provided
   */
  async createWorkItemWithId(
    entity: Omit<WorkItemEntity, "RowKey"> & { RowKey?: string },
  ): Promise<WorkItemEntity> {
    const workItemWithId: WorkItemEntity = {
      ...entity,
      RowKey: entity.RowKey || IdGenerator.generateWorkItemId(),
    };
    return this.createWorkItem(workItemWithId);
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

  /**
   * Check if an environment with the given name already exists
   */
  async isEnvironmentNameUnique(name: string): Promise<boolean> {
    try {
      const entities = this.environmentsTable.listEntities<EnvironmentEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${"ENV"} and Name eq ${name}`,
        },
      });

      // Check if any entity exists with this name
      for await (const _entity of entities) {
        return false; // Name is not unique if we find any entity
      }

      return true; // Name is unique if no entities found
    } catch (error: any) {
      log.error("Error checking environment name uniqueness", {
        name,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to check environment name uniqueness: ${error.message}`,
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
        Scope: entity.Scope as "workspace" | "project" | "flow",
        WorkspaceId: entity.WorkspaceId as string | undefined,
        ProjectId: entity.ProjectId as string | undefined,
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
          Scope: entity.Scope as EnvVariableScope,
          WorkspaceId: entity.WorkspaceId as string | undefined,
          ProjectId: entity.ProjectId as string | undefined,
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
          ProjectId: entity.ProjectId as string,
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
}
