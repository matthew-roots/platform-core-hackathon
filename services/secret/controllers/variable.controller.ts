import { APIError } from "encore.dev/api";
import log from "encore.dev/log";
import type { UpsertVariableRequestDto } from "../dto/upsert-variable.dto";
import type { ResolveVariablesRequestDto } from "../dto/resolve-variables.dto";
import type { ResolveVariablesResponseDto } from "../dto/resolve-variables-response.dto";
import type { ListVariablesRequestDto } from "../dto/list-variables.dto";
import type { VariableResponseDto } from "../dto/variable-response.dto";
import type { VariableVersionResponseDto } from "../dto/variable-version-response.dto";
import type { GetVariableVersionRequestDto } from "../dto/get-variable-version.dto";
import type { PaginatedListResponse } from "@roots-ai/platform-types/responses";
import { paginatedResponse } from "@roots-ai/platform-libraries/utils/utils";
import { PER_PAGE } from "@roots-ai/platform-libraries/constants/constants";
import type { EnvVariableEntity } from "../interfaces/azure-table.interfaces";
import { AzureTableStorageClient } from "../utils/azure-table-client.utils";
import { VariablePrecedenceResolver } from "../utils/variable-precedence.utils";
import { VariableEncryption } from "../utils/azure-encryption.utils";
import { IdGenerator } from "../utils/id-generator.utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import {
  validateEnvironmentId,
  validateVariableKey,
  validateIdField,
} from "../utils/validation.utils";

export class VariableController {
  /**
   * Create or update an environment variable
   */
  static async upsertVariable(
    req: UpsertVariableRequestDto,
  ): Promise<VariableResponseDto> {
    try {
      // Extract auth data for organizationId
      const authData = getAuthDataOrThrow();
      const organizationId = authData.organizationId;

      // Initialize dependencies
      const tableClient = new AzureTableStorageClient();

      log.info("Upserting variable", {
        environmentId: req.environmentId,
        scope: req.scope,
        key: req.key,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(
        organizationId,
        req.environmentId,
        tableClient,
      );

      // Validate variable key format
      validateVariableKey(req.key);

      // Validate scope-specific required fields
      if (req.scope === "workspace" && !req.workspaceId) {
        throw APIError.invalidArgument(
          "workspaceId is required when scope is 'workspace'",
        );
      }

      if (req.scope === "project") {
        if (!req.workspaceId) {
          throw APIError.invalidArgument(
            "workspaceId is required when scope is 'project'",
          );
        }
        if (!req.projectId) {
          throw APIError.invalidArgument(
            "projectId is required when scope is 'project'",
          );
        }
      }

      if (req.scope === "flow") {
        if (!req.workspaceId) {
          throw APIError.invalidArgument(
            "workspaceId is required when scope is 'flow'",
          );
        }
        if (!req.projectId) {
          throw APIError.invalidArgument(
            "projectId is required when scope is 'flow'",
          );
        }
        if (!req.flowId) {
          throw APIError.invalidArgument(
            "flowId is required when scope is 'flow'",
          );
        }
      }

      // Validate ID field formats
      if (req.workspaceId) {
        validateIdField(req.workspaceId, "workspaceId");
      }
      if (req.projectId) {
        validateIdField(req.projectId, "projectId");
      }
      if (req.flowId) {
        validateIdField(req.flowId, "flowId");
      }

      // Encrypt the variable value
      const encryptedValue = await VariableEncryption.encryptValue(req.value);

      // Create the variable entity with simplified RowKey format
      const variable: EnvVariableEntity = {
        PartitionKey: organizationId,
        RowKey: `${req.environmentId}:${req.scope}:${req.key}`,
        OrganizationId: organizationId,
        EnvironmentId: req.environmentId,
        VarId: IdGenerator.generateId(),
        Scope: req.scope,
        Key: req.key,
        WorkspaceId: req.workspaceId,
        ProjectId: req.projectId,
        FlowId: req.flowId,
        ValueEnc: encryptedValue,
        Version: 1,
        CreatedBy: authData.userID,
        CreatedAt: new Date(),
        UpdatedBy: authData.userID,
        UpdatedAt: new Date(),
      };

      const result = await tableClient.upsertVariable(variable);

      log.info("Variable upserted successfully", {
        environmentId: req.environmentId,
        key: req.key,
        version: result.Version,
      });

      return {
        id: result.VarId,
        scope: result.Scope,
        key: req.key,
        workspaceId: result.WorkspaceId,
        projectId: result.ProjectId,
        flowId: result.FlowId,
        createdBy: result.CreatedBy,
        createdAt: result.CreatedAt,
        updatedAt: result?.UpdatedAt || null,
        updatedBy: result?.UpdatedBy || null,
        success: true,
        version: result.Version,
      };
    } catch (error) {
      // Re-throw APIErrors (like validation errors) as-is
      if (error instanceof APIError) {
        throw error;
      }

      const e = error as Error;
      log.error("Failed to upsert variable", {
        environmentId: req.environmentId,
        key: req.key,
        error: e.message,
      });
      throw APIError.internal("Failed to upsert variable", e);
    }
  }

  /**
   * List variables for an environment with pagination
   */
  static async listVariables(
    req: ListVariablesRequestDto,
  ): Promise<PaginatedListResponse<VariableResponseDto>> {
    try {
      // Extract auth data for organizationId
      const authData = getAuthDataOrThrow();
      const organizationId = authData.organizationId;

      // Initialize table client
      const tableClient = new AzureTableStorageClient();

      // Set default page and validate
      const page = req.page || 1;

      log.info("Listing variables with pagination", {
        environmentId: req.environmentId,
        scope: req.scope,
        page,
        perPage: PER_PAGE,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(
        organizationId,
        req.environmentId,
        tableClient,
      );

      const result = await tableClient.listVariablesPaginated(
        organizationId,
        req.environmentId,
        req.scope,
        page,
        PER_PAGE,
      );

      // Transform to VariableResponseDto objects
      const variables = result.variables.map(
        (variable): VariableResponseDto => {
          return {
            id: variable.VarId,
            scope: variable.Scope,
            key: variable.Key,
            workspaceId: variable.WorkspaceId,
            projectId: variable.ProjectId,
            flowId: variable.FlowId,
            createdBy: variable.CreatedBy,
            createdAt: variable.CreatedAt,
            updatedAt: variable?.UpdatedAt || null,
            updatedBy: variable?.UpdatedBy || null,
            success: true,
            version: variable.Version,
          };
        },
      );

      log.info("Variables listed successfully with pagination", {
        environmentId: req.environmentId,
        count: variables.length,
        total: result.total,
        page,
      });

      return paginatedResponse<VariableResponseDto>({
        data: variables,
        total: result.total,
        page,
      });
    } catch (error) {
      // Re-throw APIErrors (like validation errors) as-is
      if (error instanceof APIError) {
        throw error;
      }

      const e = error as Error;
      log.error("Failed to list variables with pagination", {
        environmentId: req.environmentId,
        error: e.message,
      });
      throw APIError.internal("Failed to list variables", e);
    }
  }

  /**
   * Resolve variables with precedence rules and reference substitution
   */
  static async resolveVariables(req: {
    environmentId: string;
    workspaceId?: string;
    projectId?: string;
    flowId?: string;
  }): Promise<ResolveVariablesResponseDto> {
    try {
      // Extract auth data for organizationId
      const authData = getAuthDataOrThrow();
      const organizationId = authData.organizationId;

      // Initialize dependencies
      const tableClient = new AzureTableStorageClient();
      const precedenceResolver = new VariablePrecedenceResolver();

      log.info("Resolving variables", {
        environmentId: req.environmentId,
        workspaceId: req.workspaceId,
        projectId: req.projectId,
        flowId: req.flowId,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(
        organizationId,
        req.environmentId,
        tableClient,
      );

      // Validate hierarchical requirements for IDs
      if (req.flowId) {
        if (!req.projectId) {
          throw APIError.invalidArgument(
            "projectId is required when flowId is specified",
          );
        }
        if (!req.workspaceId) {
          throw APIError.invalidArgument(
            "workspaceId is required when flowId is specified",
          );
        }
      }

      if (req.projectId && !req.workspaceId) {
        throw APIError.invalidArgument(
          "workspaceId is required when projectId is specified",
        );
      }

      // Validate ID field formats if provided
      if (req.workspaceId) {
        validateIdField(req.workspaceId, "workspaceId");
      }
      if (req.projectId) {
        validateIdField(req.projectId, "projectId");
      }
      if (req.flowId) {
        validateIdField(req.flowId, "flowId");
      }

      const request: ResolveVariablesRequestDto = {
        organizationId,
        environmentId: req.environmentId,
        workspaceId: req.workspaceId,
        projectId: req.projectId,
        flowId: req.flowId,
      };

      const response = await precedenceResolver.resolveVariables(request);

      log.info("Variables resolved successfully", {
        environmentId: req.environmentId,
        responseEnvironmentId: response.environmentId,
      });

      return response;
    } catch (error) {
      // Re-throw APIErrors (like validation errors) as-is
      if (error instanceof APIError) {
        throw error;
      }

      const e = error as Error;
      log.error("Failed to resolve variables", {
        environmentId: req.environmentId,
        error: e.message,
      });
      throw APIError.internal("Failed to resolve variables", e);
    }
  }

  /**
   * Get a specific version of a variable
   */
  static async getVariableVersion(
    req: GetVariableVersionRequestDto,
  ): Promise<VariableVersionResponseDto> {
    try {
      // Extract auth data for organizationId
      const authData = getAuthDataOrThrow();
      const organizationId = authData.organizationId;

      // Initialize dependencies
      const tableClient = new AzureTableStorageClient();

      log.info("Getting variable version", {
        environmentId: req.environmentId,
        varId: req.varId,
        version: req.version,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(
        organizationId,
        req.environmentId,
        tableClient,
      );

      // Validate varId format (should be UUID)
      validateIdField(req.varId, "varId");

      // Validate version (should be positive integer)
      if (!Number.isInteger(req.version) || req.version <= 0) {
        throw APIError.invalidArgument("Version must be a positive integer");
      }

      // Get the variable version from version table
      const versionEntity = await tableClient.getVariableVersion(
        organizationId,
        req.varId,
        req.version,
      );

      if (!versionEntity) {
        throw APIError.notFound(
          `Variable version not found: ${req.varId} version ${req.version}`,
        );
      }

      // Get the current variable metadata to include in response
      const currentVariable = await tableClient.getVariableByVarId(
        organizationId,
        req.varId,
      );

      if (!currentVariable) {
        throw APIError.notFound(`Variable not found: ${req.varId}`);
      }

      // Verify environment access
      if (currentVariable.EnvironmentId !== req.environmentId) {
        throw APIError.notFound(
          `Variable ${req.varId} not found in environment ${req.environmentId}`,
        );
      }

      // Decrypt the value
      const decryptedValue = await VariableEncryption.decryptValue(
        versionEntity.ValueEnc,
      );

      // Build response using current variable metadata with version value
      const response: VariableVersionResponseDto = {
        id: currentVariable.VarId,
        scope: currentVariable.Scope,
        key: currentVariable.Key,
        workspaceId: currentVariable.WorkspaceId,
        projectId: currentVariable.ProjectId,
        flowId: currentVariable.FlowId,
        version: versionEntity.Version,
        success: true,
        createdAt: currentVariable.CreatedAt,
        createdBy: currentVariable.CreatedBy,
        updatedAt: versionEntity.UpdatedAt || currentVariable.UpdatedAt,
        updatedBy: versionEntity.UpdatedBy || currentVariable.UpdatedBy,
        value: decryptedValue,
      };

      return response;
    } catch (error) {
      // Re-throw APIErrors (like validation errors) as-is
      if (error instanceof APIError) {
        throw error;
      }

      const e = error as Error;
      log.error("Failed to get variable version", {
        environmentId: req.environmentId,
        varId: req.varId,
        version: req.version,
        error: e.message,
      });
      throw APIError.internal("Failed to get variable version", e);
    }
  }
}
