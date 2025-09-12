import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import { APIError, ErrCode } from "encore.dev/api";
import { TableClient, TableEntity, odata } from "@azure/data-tables";
import type {
  EnvironmentEntity,
  EnvVariableEntity,
} from "../interfaces/azure-table.interfaces";

// Encore secrets for table storage configuration
const azureStorageConnectionString = secret(
  "SECRETSVC_AZURE_STORAGE_CONNECTION_STRING",
);
const environmentsTableName = secret("SECRETSVC_ENVIRONMENTS_TABLE_NAME");
const variablesTableName = secret("SECRETSVC_VARIABLES_TABLE_NAME");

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

  constructor() {
    // Use connection string from secrets configuration
    const connectionString = azureStorageConnectionString();

    // Get environment metadata to determine if we're in local development
    const environment = appMeta().environment;
    const isLocalDevelopment =
      environment.type === "development" && environment.cloud === "local";

    // Get table names with fallback defaults for local development
    let envTableName;
    try {
      envTableName = environmentsTableName();
    } catch {
      envTableName = isLocalDevelopment ? "environments" : "";
    }

    let varTableName;
    try {
      varTableName = variablesTableName();
    } catch {
      varTableName = isLocalDevelopment ? "variables" : "";
    }

    if (!envTableName) {
      throw new Error("SECRETSVC_ENVIRONMENTS_TABLE_NAME secret is required");
    }
    if (!varTableName) {
      throw new Error("SECRETSVC_VARIABLES_TABLE_NAME secret is required");
    }

    // Client options - only allow insecure connections for local development (Azurite)
    const clientOptions = {
      allowInsecureConnection: isLocalDevelopment, // Required for HTTP connections to Azurite in local dev
    };

    this.environmentsTable = TableClient.fromConnectionString(
      connectionString,
      envTableName,
      clientOptions,
    );
    this.variablesTable = TableClient.fromConnectionString(
      connectionString,
      varTableName,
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

  async listEnvironmentsPaginated(
    page: number = 1,
    perPage: number = 10,
  ): Promise<{
    environments: EnvironmentEntity[];
    total: number;
  }> {
    try {
      // First, get the total count
      const countEntities =
        this.environmentsTable.listEntities<EnvironmentEntity>({
          queryOptions: {
            filter: odata`PartitionKey eq ${"ENV"}`,
          },
        });

      let total = 0;
      for await (const _ of countEntities) {
        total++;
      }

      // Calculate skip value for pagination
      const skip = (page - 1) * perPage;

      // Get the actual page of data
      const entities = this.environmentsTable.listEntities<EnvironmentEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${"ENV"}`,
        },
      });

      const environments: EnvironmentEntity[] = [];
      let currentIndex = 0;

      for await (const entity of entities) {
        // Skip items before our page
        if (currentIndex < skip) {
          currentIndex++;
          continue;
        }

        // Stop collecting once we have enough items for this page
        if (environments.length >= perPage) {
          break;
        }

        environments.push({
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
          Name: entity.Name as string,
          Description: entity.Description as string | undefined,
          CreatedBy: entity.CreatedBy as string,
          CreatedAt: entity.CreatedAt as Date,
        });
        currentIndex++;
      }

      return {
        environments,
        total,
      };
    } catch (error: any) {
      log.error("Error listing environments with pagination", {
        page,
        perPage,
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

      try {
        let existingVar =
          await this.variablesTable.getEntity<EnvVariableEntity>(
            entity.PartitionKey,
            entity.RowKey,
          );

        if (existingVar) {
          tableEntity.VarId = existingVar.VarId;
          tableEntity.Version += 1;
        }
      } catch (error) {
        log.debug("No existing variable found. Will insert.");
      }

      await this.variablesTable.upsertEntity(tableEntity);

      log.info("Variable upserted successfully", {
        envId: tableEntity.PartitionKey,
        rowKey: tableEntity.RowKey,
        scope: tableEntity.Scope,
      });

      return tableEntity;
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
        ...entity,
        PartitionKey: entity.partitionKey as string,
        RowKey: entity.rowKey as string,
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
          ...entity,
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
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

  async listVariablesPaginated(
    envId: string,
    scope?: string,
    page: number = 1,
    perPage: number = 10,
  ): Promise<{
    variables: EnvVariableEntity[];
    total: number;
  }> {
    try {
      // Build filter - include scope filter only if scope is provided and not empty
      const baseFilter = `PartitionKey eq '${envId}'`;
      const filter =
        scope && scope.trim() !== ""
          ? `${baseFilter} and Scope eq '${scope}'`
          : baseFilter;

      // First, get the total count
      const countEntities = this.variablesTable.listEntities<EnvVariableEntity>(
        {
          queryOptions: {
            filter: filter,
          },
        },
      );

      let total = 0;
      for await (const _ of countEntities) {
        total++;
      }

      // Calculate skip value for pagination
      const skip = (page - 1) * perPage;

      // Get the actual page of data
      const entities = this.variablesTable.listEntities<EnvVariableEntity>({
        queryOptions: {
          filter: filter,
        },
      });

      const variables: EnvVariableEntity[] = [];
      let currentIndex = 0;

      for await (const entity of entities) {
        // Skip items before our page
        if (currentIndex < skip) {
          currentIndex++;
          continue;
        }

        // Stop collecting once we have enough items for this page
        if (variables.length >= perPage) {
          break;
        }

        variables.push({
          ...entity,
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
        });

        currentIndex++;
      }

      return { variables, total };
    } catch (error: any) {
      log.error("Error listing variables paginated", {
        envId,
        scope,
        page,
        perPage,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to list variables with pagination: ${error.message}`,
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
}
