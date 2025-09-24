import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import { APIError, ErrCode } from "encore.dev/api";
import { TableClient, TableEntity, odata } from "@azure/data-tables";
import type {
  EnvironmentEntity,
  EnvVariableEntity,
  EnvVariableVersionEntity,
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
  private variablesVersionsTable: TableClient;

  constructor() {
    // Use connection string from secrets configuration
    const connectionString = azureStorageConnectionString();

    // Get environment metadata to determine if we're in local development
    const environment = appMeta().environment;
    const isLocalDevelopment =
      environment.type === "test" || environment.name === "local";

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

    let varVersionsTableName = `${varTableName}Versions`;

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
    this.variablesVersionsTable = TableClient.fromConnectionString(
      connectionString,
      varVersionsTableName,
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
        this.variablesVersionsTable.createTable(),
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
        organizationId: entity.OrganizationId,
        environmentId: entity.EnvironmentId,
        name: entity.Name,
      });

      return entity;
    } catch (error: any) {
      log.error("Error creating environment", {
        organizationId: entity.OrganizationId,
        environmentId: entity.EnvironmentId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to create environment: ${error.message}`,
      );
    }
  }

  async getEnvironment(
    organizationId: string,
    environmentId: string,
  ): Promise<EnvironmentEntity | null> {
    try {
      const rowKey = `${organizationId}:${environmentId}`;
      const entity = await this.environmentsTable.getEntity<EnvironmentEntity>(
        organizationId, // Use organizationId as partition key
        rowKey,
      );

      return {
        PartitionKey: entity.partitionKey as string,
        RowKey: entity.rowKey as string,
        EnvironmentId: entity.EnvironmentId as string,
        OrganizationId: entity.OrganizationId as string,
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
        organizationId,
        environmentId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to get environment: ${error.message}`,
      );
    }
  }

  async listEnvironmentsPaginated(
    organizationId: string,
    page: number = 1,
    perPage: number = 10,
  ): Promise<{
    environments: EnvironmentEntity[];
    total: number;
  }> {
    try {
      // Calculate skip value for pagination
      const skip = (page - 1) * perPage;

      // Single-pass approach: stream through all entities once
      const entities = this.environmentsTable.listEntities<EnvironmentEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${organizationId}`,
        },
      });

      const environments: EnvironmentEntity[] = [];
      let total = 0;

      for await (const entity of entities) {
        total++;

        // Only collect entities within our page range
        if (total > skip && environments.length < perPage) {
          environments.push({
            PartitionKey: entity.partitionKey as string,
            RowKey: entity.rowKey as string,
            EnvironmentId: entity.EnvironmentId as string,
            OrganizationId: entity.OrganizationId as string,
            Name: entity.Name as string,
            Description: entity.Description as string | undefined,
            CreatedBy: entity.CreatedBy as string,
            CreatedAt: entity.CreatedAt as Date,
          });
        }

        // Early termination optimization: if we have our page and we're past the page range,
        // we still need to continue counting for the total, but we can stop if we only need the page
        // However, since we need the total count, we must continue through all entities
      }

      return {
        environments,
        total,
      };
    } catch (error: any) {
      log.error("Error listing environments with pagination", {
        organizationId,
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
   * Check if an environment with the given name already exists within a organization
   */
  async isEnvironmentNameUnique(
    organizationId: string,
    name: string,
  ): Promise<boolean> {
    try {
      const entities = this.environmentsTable.listEntities<EnvironmentEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${organizationId} and Name eq ${name}`,
        },
      });

      // Check if any entity exists with this name
      for await (const _entity of entities) {
        return false; // Name is not unique if we find any entity
      }

      return true; // Name is unique if no entities found
    } catch (error: any) {
      log.error("Error checking environment name uniqueness", {
        organizationId,
        name,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to check environment name uniqueness: ${error.message}`,
      );
    }
  }

  /**
   * Update an existing environment
   */
  async updateEnvironment(
    entity: EnvironmentEntity,
  ): Promise<EnvironmentEntity> {
    try {
      const tableEntity: TableEntity<EnvironmentEntity> = {
        partitionKey: entity.PartitionKey,
        rowKey: entity.RowKey,
        EnvironmentId: entity.EnvironmentId,
        OrganizationId: entity.OrganizationId,
        Name: entity.Name,
        Description: entity.Description,
        CreatedBy: entity.CreatedBy,
        CreatedAt: entity.CreatedAt,
        PartitionKey: entity.PartitionKey,
        RowKey: entity.RowKey,
      };

      await this.environmentsTable.updateEntity(tableEntity, "Replace");

      log.info("Environment updated successfully", {
        organizationId: entity.OrganizationId,
        environmentId: entity.EnvironmentId,
        name: entity.Name,
      });

      return {
        PartitionKey: entity.PartitionKey,
        RowKey: entity.RowKey,
        EnvironmentId: entity.EnvironmentId,
        OrganizationId: entity.OrganizationId,
        Name: entity.Name,
        Description: entity.Description,
        CreatedBy: entity.CreatedBy,
        CreatedAt: entity.CreatedAt,
      };
    } catch (error: any) {
      log.error("Error updating environment", {
        organizationId: entity.OrganizationId,
        environmentId: entity.EnvironmentId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to update environment: ${error.message}`,
      );
    }
  }

  /**
   * Delete an environment
   */
  async deleteEnvironment(
    organizationId: string,
    environmentId: string,
  ): Promise<void> {
    try {
      const rowKey = `${organizationId}:${environmentId}`;
      await this.environmentsTable.deleteEntity(organizationId, rowKey);

      log.info("Environment deleted successfully", {
        organizationId,
        environmentId,
      });
    } catch (error: any) {
      log.error("Error deleting environment", {
        organizationId,
        environmentId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to delete environment: ${error.message}`,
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
          log.debug("Existing variable found. Will update.", {
            key: existingVar.Key,
          });
          tableEntity.VarId = existingVar.VarId;
          tableEntity.CreatedAt = existingVar.CreatedAt;
          tableEntity.CreatedBy = existingVar.CreatedBy;
          tableEntity.UpdatedAt = new Date();
          tableEntity.UpdatedBy = entity.UpdatedBy || entity.CreatedBy;
          tableEntity.Version = (existingVar.Version || 1) + 1;
          const varVersionEntity: TableEntity<EnvVariableVersionEntity> = {
            partitionKey: entity.PartitionKey,
            rowKey: `${existingVar.VarId}:${existingVar.Version || 1}`,
            Key: existingVar.Key as string,
            WorkspaceId: existingVar.WorkspaceId,
            ProjectId: existingVar.ProjectId,
            FlowId: existingVar.FlowId,
            ValueEnc: existingVar.ValueEnc as string,
            Version: existingVar.Version || 1,
            UpdatedBy: existingVar.UpdatedBy,
            UpdatedAt: existingVar.UpdatedAt,
          };
          try {
            await this.variablesVersionsTable.createEntity(varVersionEntity);
            log.debug("Existing variable version saved.", {
              key: tableEntity.Key,
            });
          } catch (error) {
            log.error("Error saving variable version", {
              varVersionEntity,
            });
          }
        }
      } catch (error) {
        log.debug("No existing variable found. Will insert.");
        const varVersionEntity: TableEntity<EnvVariableVersionEntity> = {
          partitionKey: tableEntity.PartitionKey,
          rowKey: `${tableEntity.VarId}:${tableEntity.Version || 1}`,
          Key: tableEntity.Key as string,
          WorkspaceId: tableEntity.WorkspaceId,
          ProjectId: tableEntity.ProjectId,
          FlowId: tableEntity.FlowId,
          ValueEnc: tableEntity.ValueEnc as string,
          Version: tableEntity.Version || 1,
          UpdatedBy: tableEntity.UpdatedBy,
          UpdatedAt: tableEntity.UpdatedAt,
        };
        try {
          await this.variablesVersionsTable.createEntity(varVersionEntity);
          log.debug("Existing variable version saved.", {
            key: tableEntity.Key,
          });
        } catch (error) {
          log.error("Error saving variable version", {
            varVersionEntity,
          });
        }
      }

      await this.variablesTable.upsertEntity(tableEntity);

      log.debug("Variable upserted successfully", { key: tableEntity.Key });

      return tableEntity;
    } catch (error: any) {
      log.error("Error upserting variable", {
        organizationId: entity.OrganizationId,
        environmentId: entity.EnvironmentId,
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
    organizationId: string,
    environmentId: string,
    scope: string,
    key: string,
  ): Promise<EnvVariableEntity | null> {
    try {
      const rowKey = `${environmentId}:${scope}:${key}`;
      const entity = await this.variablesTable.getEntity<EnvVariableEntity>(
        organizationId,
        rowKey,
      );
      return {
        ...entity,
        PartitionKey: entity.partitionKey as string,
        RowKey: entity.rowKey as string,
        OrganizationId: entity.OrganizationId as string,
        EnvironmentId: entity.EnvironmentId as string,
        Key: entity.Key as string,
      };
    } catch (error: any) {
      if (error?.statusCode === 404) {
        return null;
      }

      log.error("Error getting variable", {
        organizationId,
        environmentId,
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

  async getVariableByVarId(
    organizationId: string,
    varId: string,
  ): Promise<EnvVariableEntity | null> {
    try {
      // Since we don't have a direct varId index, we need to query by PartitionKey and filter by VarId
      const entities = this.variablesTable.listEntities<EnvVariableEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${organizationId} and VarId eq ${varId}`,
        },
      });

      // Should only find one variable with this varId
      for await (const entity of entities) {
        return {
          ...entity,
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
          OrganizationId: entity.OrganizationId as string,
          EnvironmentId: entity.EnvironmentId as string,
          Key: entity.Key as string,
          CreatedAt: entity.CreatedAt as Date,
          CreatedBy: entity.CreatedBy as string,
          UpdatedAt: entity.UpdatedAt as Date | undefined,
          UpdatedBy: entity.UpdatedBy as string | undefined,
        };
      }

      return null;
    } catch (error: any) {
      log.error("Error getting variable by varId", {
        organizationId,
        varId,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to get variable by varId: ${error.message}`,
      );
    }
  }

  async listVariablesByScope(
    organizationId: string,
    environmentId: string,
    scope: string,
  ): Promise<EnvVariableEntity[]> {
    try {
      const entities = this.variablesTable.listEntities<EnvVariableEntity>({
        queryOptions: {
          filter: odata`PartitionKey eq ${organizationId} and EnvironmentId eq ${environmentId} and Scope eq ${scope}`,
        },
      });

      const variables: EnvVariableEntity[] = [];
      for await (const entity of entities) {
        variables.push({
          ...entity,
          PartitionKey: entity.partitionKey as string,
          RowKey: entity.rowKey as string,
          OrganizationId: entity.OrganizationId as string,
          EnvironmentId: entity.EnvironmentId as string,
          Key: entity.Key as string,
        });
      }

      return variables;
    } catch (error: any) {
      log.error("Error listing variables by scope", {
        organizationId,
        environmentId,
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
    organizationId: string,
    environmentId: string,
    scope?: string,
    page: number = 1,
    perPage: number = 10,
  ): Promise<{
    variables: EnvVariableEntity[];
    total: number;
  }> {
    try {
      // Build filter - include scope filter only if scope is provided and not empty
      const baseFilter = `PartitionKey eq '${organizationId}' and EnvironmentId eq '${environmentId}'`;
      const filter =
        scope && scope.trim() !== ""
          ? `${baseFilter} and Scope eq '${scope}'`
          : baseFilter;

      // Calculate skip value for pagination
      const skip = (page - 1) * perPage;

      // Single-pass approach: stream through all entities once
      const entities = this.variablesTable.listEntities<EnvVariableEntity>({
        queryOptions: {
          filter: filter,
        },
      });

      const variables: EnvVariableEntity[] = [];
      let total = 0;

      for await (const entity of entities) {
        total++;

        // Only collect entities within our page range
        if (total > skip && variables.length < perPage) {
          variables.push({
            ...entity,
            PartitionKey: entity.partitionKey as string,
            RowKey: entity.rowKey as string,
            OrganizationId: entity.OrganizationId as string,
            EnvironmentId: entity.EnvironmentId as string,
            Key: entity.Key as string,
            CreatedAt: entity.CreatedAt as Date,
            CreatedBy: entity.CreatedBy as string,
            UpdatedAt: entity.UpdatedAt as Date | undefined,
            UpdatedBy: entity.UpdatedBy as string | undefined,
          });
        }

        // Early termination optimization: if we have our page and we're past the page range,
        // we still need to continue counting for the total, but we can stop if we only need the page
        // However, since we need the total count, we must continue through all entities
      }

      return { variables, total };
    } catch (error: any) {
      log.error("Error listing variables paginated", {
        organizationId,
        environmentId,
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
    organizationId: string,
    environmentId: string,
    scope: string,
    key: string,
  ): Promise<void> {
    try {
      const rowKey = `${environmentId}:${scope}:${key}`;
      await this.variablesTable.deleteEntity(organizationId, rowKey);

      log.info("Variable deleted successfully", {
        organizationId,
        environmentId,
        scope,
        key,
      });
    } catch (error: any) {
      if (error?.statusCode === 404) {
        // Variable doesn't exist, which is fine for delete operation
        return;
      }

      log.error("Error deleting variable", {
        organizationId,
        environmentId,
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

  async getVariableVersion(
    organizationId: string,
    varId: string,
    version: number,
  ): Promise<EnvVariableVersionEntity | null> {
    try {
      const rowKey = `${varId}:${version}`;
      const entity =
        await this.variablesVersionsTable.getEntity<EnvVariableVersionEntity>(
          organizationId,
          rowKey,
        );

      return entity;
    } catch (error: any) {
      if (error?.statusCode === 404) {
        return null;
      }

      log.error("Error getting variable version", {
        organizationId,
        varId,
        version,
        error: error.message,
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to get variable version: ${error.message}`,
      );
    }
  }
}
