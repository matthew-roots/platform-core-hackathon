import { api, APIError, Query } from "encore.dev/api";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import type {
  ResolveVariablesRequestDto,
  ResolveVariablesResponseDto,
  VariableScope,
} from "./dto/variable-resolution.dto";
import type { EnvVariableEntity } from "./interfaces/azure-table.interfaces";
import { AzureTableStorageClient } from "./utils/azure-table-client.utils";
import { VariablePrecedenceResolver } from "./utils/variable-precedence.utils";
import { VariableEncryption } from "./utils/azure-encryption.utils";
import { IdGenerator } from "./utils/id-generator.utils";

// Initialize utility classes
const tableClient = new AzureTableStorageClient();
const precedenceResolver = new VariablePrecedenceResolver();

// Helper functions
/**
 * Validate environment ID format and existence
 */
async function validateEnvironmentId(environmentId: string): Promise<void> {
  // 1. Validate UUID v7 format
  if (!IdGenerator.isValidUUIDv7(environmentId)) {
    throw APIError.invalidArgument(
      "Invalid environmentId format. Must be a valid UUID v7.",
    );
  }

  // 2. Validate environment exists
  const environment = await tableClient.getEnvironment(environmentId);
  if (!environment) {
    throw APIError.notFound(`Environment ${environmentId} not found.`);
  }
}

/**
 * Validate that a key is a valid identifier in both Python and TypeScript
 */
function validateVariableKey(key: string): void {
  if (!key || typeof key !== "string") {
    throw APIError.invalidArgument(
      "Variable key is required and must be a string",
    );
  }

  // Check if key is a valid identifier for both Python and TypeScript
  // Valid identifier: starts with letter or underscore, followed by letters, digits, or underscores
  const identifierRegex = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

  if (!identifierRegex.test(key)) {
    throw APIError.invalidArgument(
      "Variable key must be a valid identifier (start with letter or underscore, followed by letters, digits, or underscores only)",
    );
  }

  // Check against Python reserved keywords
  const pythonKeywords = [
    "False",
    "None",
    "True",
    "and",
    "as",
    "assert",
    "async",
    "await",
    "break",
    "class",
    "continue",
    "def",
    "del",
    "elif",
    "else",
    "except",
    "finally",
    "for",
    "from",
    "global",
    "if",
    "import",
    "in",
    "is",
    "lambda",
    "nonlocal",
    "not",
    "or",
    "pass",
    "raise",
    "return",
    "try",
    "while",
    "with",
    "yield",
  ];

  // Check against TypeScript/JavaScript reserved keywords
  const tsKeywords = [
    "abstract",
    "any",
    "as",
    "asserts",
    "bigint",
    "boolean",
    "break",
    "case",
    "catch",
    "class",
    "const",
    "constructor",
    "continue",
    "debugger",
    "declare",
    "default",
    "delete",
    "do",
    "else",
    "enum",
    "export",
    "extends",
    "false",
    "finally",
    "for",
    "from",
    "function",
    "get",
    "if",
    "implements",
    "import",
    "in",
    "infer",
    "instanceof",
    "interface",
    "is",
    "keyof",
    "let",
    "module",
    "namespace",
    "never",
    "new",
    "null",
    "number",
    "object",
    "of",
    "package",
    "private",
    "protected",
    "public",
    "readonly",
    "require",
    "return",
    "set",
    "static",
    "string",
    "super",
    "switch",
    "symbol",
    "this",
    "throw",
    "true",
    "try",
    "type",
    "typeof",
    "undefined",
    "unique",
    "unknown",
    "var",
    "void",
    "while",
    "with",
    "yield",
  ];

  if (pythonKeywords.includes(key) || tsKeywords.includes(key)) {
    throw APIError.invalidArgument(
      `Variable key '${key}' is a reserved keyword in Python or TypeScript and cannot be used`,
    );
  }
}

/**
 * Validate ID fields (workspaceId, projectId, flowId) format
 */
function validateIdField(id: string, fieldName: string): void {
  if (!id || typeof id !== "string") {
    throw APIError.invalidArgument(
      `${fieldName} is required and must be a string`,
    );
  }

  // Allow alphanumeric characters, space, dash, and underscore
  const idRegex = /^[a-zA-Z0-9 _-]+$/;

  if (!idRegex.test(id)) {
    throw APIError.invalidArgument(
      `${fieldName} must contain only alphanumeric characters, spaces, dashes, and underscores`,
    );
  }
}

/**
 * Build scope suffix for RowKey based on variable scope
 */
function buildScopeSuffix(
  scope: VariableScope,
  workspaceId?: string,
  projectId?: string,
  flowId?: string,
): string {
  switch (scope) {
    case "workspace":
      return workspaceId ? `:${workspaceId}` : "";
    case "project":
      return workspaceId && projectId ? `:${workspaceId}.${projectId}` : "";
    case "flow":
      return workspaceId && projectId && flowId
        ? `:${workspaceId}.${projectId}.${flowId}`
        : "";
    default:
      return "";
  }
}

// API Types for requests and responses
interface CreateEnvironmentRequest {
  environmentId?: string; // Optional - will auto-generate UUID v7 if not provided
  name: string;
  createdBy: string;
}

// Environment Management APIs

/**
 * Create a new environment
 */
export const createEnvironment = api(
  {
    method: "POST",
    path: "/environments",
    auth: true,
    expose: true,
  },
  async (
    req: CreateEnvironmentRequest,
  ): Promise<{ success: boolean; environmentId: string }> => {
    try {
      // Validation 1: If environmentId is supplied, validate it as UUID v7 format
      if (req.environmentId && !IdGenerator.isValidUUIDv7(req.environmentId)) {
        throw APIError.invalidArgument(
          "Invalid environmentId format. Must be a valid UUID v7.",
        );
      }

      // Validation 2: Check that the name is unique
      const isNameUnique = await tableClient.isEnvironmentNameUnique(req.name);
      if (!isNameUnique) {
        throw APIError.invalidArgument(
          `Environment name '${req.name}' already exists. Please choose a different name.`,
        );
      }

      // Generate UUID v7 if environmentId not provided
      const environmentId =
        req.environmentId || IdGenerator.generateEnvironmentId();

      log.info("Creating environment", {
        environmentId,
      });

      await tableClient.createEnvironment({
        PartitionKey: "ENV",
        RowKey: environmentId,
        Name: req.name,
        CreatedBy: req.createdBy,
        CreatedAt: new Date(),
      });

      log.info("Environment created successfully", {
        environmentId,
      });

      return {
        success: true,
        environmentId,
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to create environment", {
        environmentId: req.environmentId,
        error: e.message,
      });
      throw APIError.internal("Failed to create environment", e);
    }
  },
);

/**
 * List all environments
 */
export const listEnvironments = api(
  {
    method: "GET",
    path: "/environments",
    auth: true,
    expose: true,
  },
  async (): Promise<{
    environments: Array<{
      environmentId: string;
      name: string;
      description?: string;
      createdBy: string;
      createdAt: string;
    }>;
  }> => {
    try {
      log.info("Listing environments");

      const environments = await tableClient.listEnvironments();

      const result = environments.map((env) => ({
        environmentId: env.RowKey,
        name: env.Name,
        description: env.Description,
        createdBy: env.CreatedBy,
        createdAt: env.CreatedAt.toISOString(),
      }));

      log.info("Environments listed successfully", {
        count: result.length,
      });

      return {
        environments: result,
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to list environments", {
        error: e.message,
      });
      throw APIError.internal("Failed to list environments", e);
    }
  },
);

// Variable Management APIs

/**
 * Create or update an environment variable
 */
export const upsertVariable = api(
  {
    method: "PUT",
    path: "/environments/:environmentId/variables",
    auth: true,
    expose: true,
  },
  async (req: {
    environmentId: string;
    scope: VariableScope;
    key: string;
    value: string;
    workspaceId?: string;
    projectId?: string;
    flowId?: string;
    createdBy: string;
  }): Promise<{ success: boolean; version: number }> => {
    try {
      log.info("Upserting variable", {
        environmentId: req.environmentId,
        scope: req.scope,
        key: req.key,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(req.environmentId);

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
      const scopeSuffix = buildScopeSuffix(
        req.scope,
        req.workspaceId,
        req.projectId,
        req.flowId,
      );

      const variable: EnvVariableEntity = {
        PartitionKey: req.environmentId,
        RowKey: `${req.scope}:${req.key}${scopeSuffix}`,
        Scope: req.scope,
        WorkspaceId: req.workspaceId,
        ProjectId: req.projectId,
        FlowId: req.flowId,
        ValueEnc: encryptedValue,
        Version: 1,
        CreatedBy: req.createdBy,
        CreatedAt: new Date(),
      };

      const result = await tableClient.upsertVariable(variable);

      log.info("Variable upserted successfully", {
        environmentId: req.environmentId,
        key: req.key,
        version: result.Version,
      });

      return {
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
  },
);

/**
 * List variables for an environment
 */
export const listVariables = api(
  {
    method: "GET",
    path: "/environments/:environmentId/variables",
    auth: true,
    expose: true,
  },
  async (req: {
    environmentId: string;
    scope?: Query<VariableScope>;
    includeSecrets?: Query<boolean>;
  }): Promise<{
    variables: Array<{
      key: string;
      scope: string;
      version: number;
      createdAt: string;
    }>;
  }> => {
    try {
      log.info("Listing variables", {
        environmentId: req.environmentId,
        scope: req.scope,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(req.environmentId);

      const scope = req.scope || "workspace";
      const variables = await tableClient.listVariablesByScope(
        req.environmentId,
        scope,
      );

      // Transform and filter results (don't include encrypted values in list)
      const result = variables.map((variable) => ({
        key: variable.RowKey.split(":")[1],
        scope: variable.Scope,
        version: variable.Version,
        createdAt: variable.CreatedAt.toISOString(),
      }));

      log.info("Variables listed successfully", {
        environmentId: req.environmentId,
        count: result.length,
      });

      return { variables: result };
    } catch (error) {
      // Re-throw APIErrors (like validation errors) as-is
      if (error instanceof APIError) {
        throw error;
      }

      const e = error as Error;
      log.error("Failed to list variables", {
        environmentId: req.environmentId,
        error: e.message,
      });
      throw APIError.internal("Failed to list variables", e);
    }
  },
);

// Variable Resolution APIs

/**
 * Resolve variables with precedence rules and reference substitution
 */
export const resolveVariables = api(
  {
    method: "POST",
    path: "/environments/:environmentId/resolve",
    auth: true,
    expose: true,
  },
  async (req: {
    environmentId: string;
    workspaceId?: string;
    projectId?: string;
    flowId?: string;
  }): Promise<ResolveVariablesResponseDto> => {
    try {
      log.info("Resolving variables", {
        environmentId: req.environmentId,
        workspaceId: req.workspaceId,
        projectId: req.projectId,
        flowId: req.flowId,
      });

      // Validate environment ID format and existence
      await validateEnvironmentId(req.environmentId);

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
        environmentId: req.environmentId,
        workspaceId: req.workspaceId,
        projectId: req.projectId,
        flowId: req.flowId,
      };

      const response = await precedenceResolver.resolveVariables(request);

      log.info("Variables resolved successfully", {
        environmentId: req.environmentId,
        envId: response.envId,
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
  },
);

// Health and Status APIs

/**
 * Health check for the secrets service
 */
export const healthCheck = api(
  { method: "GET", path: "/secrets/health", expose: true },
  async (): Promise<{
    status: string;
    timestamp: string;
    services: Record<string, string>;
  }> => {
    try {
      // Test local storage access (if in development mode)
      const environment = appMeta().environment;
      const isLocalMode =
        environment.type === "development" && environment.cloud === "local";

      return {
        status: "healthy",
        timestamp: new Date().toISOString(),
        services: {
          tableStorage: isLocalMode ? "local-mock" : "azure-tables",
          encryption: "aes-256-gcm",
          k8sSecrets: isLocalMode ? "local-mock" : "kubernetes-api",
        },
      };
    } catch (error) {
      const e = error as Error;
      log.error("Health check failed", { error: e.message });
      throw APIError.internal("Service health check failed", e);
    }
  },
);
