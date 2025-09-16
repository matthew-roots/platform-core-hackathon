import { APIError } from "encore.dev/api";
import log from "encore.dev/log";
import type { UpsertVariableRequestDto } from "../dto/upsert-variable.dto";
import type { ResolveVariablesRequestDto } from "../dto/resolve-variables.dto";
import type { ResolveVariablesResponseDto } from "../dto/resolve-variables-response.dto";
import type { ListVariablesRequestDto } from "../dto/list-variables.dto";
import type { VariableResponseDto } from "../dto/variable-response.dto";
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
      // Extract auth data for tenantId
      const authData = getAuthDataOrThrow();
      const tenantId = authData.tenantId;

      // Initialize dependencies
      const tableClient = new AzureTableStorageClient();
      const precedenceResolver = new VariablePrecedenceResolver();

      log.info("Upserting variable", {
        environmentId: req.environmentId,
        scope: req.scope,
        key: req.key,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(tenantId, req.environmentId, tableClient);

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

      // Create the variable entity
      const scopeSuffix = precedenceResolver.buildScopeSuffix(
        req.scope,
        req.workspaceId,
        req.projectId,
        req.flowId,
      );

      const variable: EnvVariableEntity = {
        PartitionKey: tenantId,
        RowKey: `${tenantId}:${req.environmentId}:${req.scope}:${req.key}${scopeSuffix}`,
        TenantId: tenantId,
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
        updatedAt: null,
        updatedBy: null,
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
      // Extract auth data for tenantId
      const authData = getAuthDataOrThrow();
      const tenantId = authData.tenantId;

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
      await validateEnvironmentId(tenantId, req.environmentId, tableClient);

      const result = await tableClient.listVariablesPaginated(
        tenantId,
        req.environmentId,
        req.scope,
        page,
        PER_PAGE,
      );

      // Transform to VariableResponseDto objects
      const variables = result.variables.map(
        (variable): VariableResponseDto => {
          const key = variable.RowKey.split(":")[1];
          return {
            id: variable.VarId,
            scope: variable.Scope,
            key,
            workspaceId: variable.WorkspaceId,
            projectId: variable.ProjectId,
            flowId: variable.FlowId,
            createdBy: variable.CreatedBy,
            createdAt: variable.CreatedAt,
            updatedAt: null,
            updatedBy: null,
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
      // Extract auth data for tenantId
      const authData = getAuthDataOrThrow();
      const tenantId = authData.tenantId;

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
      await validateEnvironmentId(tenantId, req.environmentId, tableClient);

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
        tenantId,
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
}
