import { api, APIError, Query } from "encore.dev/api";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import type {
  VariableResolutionRequest,
  VariableResolutionResponse,
  VariableScope,
} from "./interfaces/variable-resolution.interfaces";
import type { EnvVariableEntity } from "./interfaces/azure-table.interfaces";
import type { WorkflowSecretInjection } from "./interfaces/k8s-secrets.interfaces";
import { AzureTableStorageClient } from "./utils/azure-table-client.utils";
import { VariablePrecedenceResolver } from "./utils/variable-precedence.utils";
import { K8sSecretsManager } from "./utils/k8s-secrets-manager.utils";
import { VariableEncryption } from "./utils/azure-encryption.utils";

// Initialize utility classes
const tableClient = new AzureTableStorageClient();
const precedenceResolver = new VariablePrecedenceResolver();
const secretsManager = new K8sSecretsManager();

// Helper functions
/**
 * Build scope suffix for RowKey based on variable scope
 */
function buildScopeSuffix(
  scope: "workspace" | "agent" | "flow",
  agentId?: string,
  flowId?: string,
): string {
  switch (scope) {
    case "workspace":
      return "";
    case "agent":
      return agentId ? `:${agentId}` : "";
    case "flow":
      return flowId ? `:${flowId}` : "";
    default:
      return "";
  }
}

// API Types for requests and responses
interface CreateOrganizationRequest {
  organizationId: string;
  name: string;
  createdBy: string;
}

// Organization Management APIs

/**
 * Create a new organization for secrets management
 */
export const createOrganization = api(
  { method: "POST", path: "/organizations", auth: true },
  async (
    req: CreateOrganizationRequest,
  ): Promise<{ success: boolean; organizationId: string }> => {
    try {
      log.info("Creating organization", { organizationId: req.organizationId });

      await tableClient.createOrganization({
        PartitionKey: "ORG",
        RowKey: req.organizationId,
        Name: req.name,
        EncryptionKeyRef: `mock-key-${req.organizationId}`,
        CreatedAt: new Date(),
      });

      log.info("Organization created successfully", {
        organizationId: req.organizationId,
      });

      return {
        success: true,
        organizationId: req.organizationId,
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to create organization", {
        organizationId: req.organizationId,
        error: e.message,
      });
      throw APIError.internal("Failed to create organization", e);
    }
  },
);

/**
 * Create a new environment within an organization
 */
export const createEnvironment = api(
  {
    method: "POST",
    path: "/organizations/:organizationId/environments",
    auth: true,
  },
  async (req: {
    organizationId: string;
    environmentId: string;
    name: string;
    createdBy: string;
  }): Promise<{ success: boolean; environmentId: string }> => {
    try {
      log.info("Creating environment", {
        organizationId: req.organizationId,
        environmentId: req.environmentId,
      });

      await tableClient.createEnvironment({
        PartitionKey: req.organizationId,
        RowKey: req.environmentId,
        Name: req.name,
        CreatedBy: req.createdBy,
        CreatedAt: new Date(),
      });

      log.info("Environment created successfully", {
        organizationId: req.organizationId,
        environmentId: req.environmentId,
      });

      return {
        success: true,
        environmentId: req.environmentId,
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to create environment", {
        organizationId: req.organizationId,
        environmentId: req.environmentId,
        error: e.message,
      });
      throw APIError.internal("Failed to create environment", e);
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
    path: "/organizations/:organizationId/environments/:environmentId/variables",
    auth: true,
  },
  async (req: {
    organizationId: string;
    environmentId: string;
    scope: "workspace" | "agent" | "flow";
    key: string;
    value: string;
    workspaceId?: string;
    agentId?: string;
    flowId?: string;
    createdBy: string;
  }): Promise<{ success: boolean; version: number }> => {
    try {
      log.info("Upserting variable", {
        organizationId: req.organizationId,
        environmentId: req.environmentId,
        scope: req.scope,
        key: req.key,
      });

      // Encrypt the variable value
      const { encryptedValue, nonce } = await VariableEncryption.encryptValue(
        req.value,
        req.organizationId,
      );

      // Create the variable entity
      const scopeSuffix = buildScopeSuffix(req.scope, req.agentId, req.flowId);

      const variable: EnvVariableEntity = {
        PartitionKey: req.environmentId,
        RowKey: `${req.scope}:${req.key}${scopeSuffix}`,
        Scope: req.scope,
        WorkspaceId: req.workspaceId,
        AgentId: req.agentId,
        FlowId: req.flowId,
        ValueEnc: encryptedValue,
        Nonce: nonce,
        Version: 1,
        CreatedBy: req.createdBy,
        CreatedAt: new Date(),
      };

      const result = await tableClient.upsertVariable(variable);

      log.info("Variable upserted successfully", {
        organizationId: req.organizationId,
        environmentId: req.environmentId,
        key: req.key,
        version: result.Version,
      });

      return {
        success: true,
        version: result.Version,
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to upsert variable", {
        organizationId: req.organizationId,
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
    path: "/organizations/:organizationId/environments/:environmentId/variables",
  },
  async (req: {
    organizationId: string;
    environmentId: string;
    scope?: Query<"workspace" | "agent" | "flow">;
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
        organizationId: req.organizationId,
        environmentId: req.environmentId,
        scope: req.scope,
      });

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
        organizationId: req.organizationId,
        environmentId: req.environmentId,
        count: result.length,
      });

      return { variables: result };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to list variables", {
        organizationId: req.organizationId,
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
    path: "/organizations/:organizationId/resolve",
    auth: true,
  },
  async (req: {
    organizationId: string;
    environmentId?: string;
    workItemId?: string;
    scope?: VariableScope;
    requiredVariables?: string[];
  }): Promise<VariableResolutionResponse> => {
    try {
      log.info("Resolving variables", {
        organizationId: req.organizationId,
        environmentId: req.environmentId,
        workItemId: req.workItemId,
        scope: req.scope,
      });

      const request: VariableResolutionRequest = {
        organizationId: req.organizationId,
        environmentId: req.environmentId,
        workItemId: req.workItemId,
        scope: req.scope,
        requiredVariables: req.requiredVariables,
      };

      const response = await precedenceResolver.resolveVariables(request);

      log.info("Variables resolved successfully", {
        organizationId: req.organizationId,
        totalCount: response.totalCount,
      });

      return response;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to resolve variables", {
        organizationId: req.organizationId,
        error: e.message,
      });
      throw APIError.internal("Failed to resolve variables", e);
    }
  },
);

// Kubernetes Secrets Integration APIs

/**
 * Inject variables as Kubernetes secrets for workflow execution
 */
export const injectWorkflowSecrets = api(
  { method: "POST", path: "/workflows/:workItemId/secrets", auth: true },
  async (req: {
    workItemId: string;
    environmentId: string;
    variables: Record<string, string>;
    ttlMinutes?: number;
  }): Promise<{ success: boolean; secretName: string }> => {
    try {
      log.info("Injecting workflow secrets", {
        workItemId: req.workItemId,
        environmentId: req.environmentId,
        variableCount: Object.keys(req.variables).length,
      });

      const injection: WorkflowSecretInjection = {
        workItemId: req.workItemId,
        secretName: `workflow-${req.workItemId}`,
        environmentId: req.environmentId,
        variables: req.variables,
      };

      const secretName = await secretsManager.injectWorkflowSecrets(injection);

      log.info("Workflow secrets injected successfully", {
        workItemId: req.workItemId,
        secretName,
      });

      return {
        success: true,
        secretName,
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to inject workflow secrets", {
        workItemId: req.workItemId,
        error: e.message,
      });
      throw APIError.internal("Failed to inject workflow secrets", e);
    }
  },
);

/**
 * Cleanup workflow secrets after execution
 */
export const cleanupWorkflowSecrets = api(
  { method: "DELETE", path: "/workflows/:workItemId/secrets", auth: true },
  async (req: { workItemId: string }): Promise<{ success: boolean }> => {
    try {
      log.info("Cleaning up workflow secrets", { workItemId: req.workItemId });

      await secretsManager.cleanupWorkflowSecrets(req.workItemId);

      log.info("Workflow secrets cleaned up successfully", {
        workItemId: req.workItemId,
      });

      return { success: true };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to cleanup workflow secrets", {
        workItemId: req.workItemId,
        error: e.message,
      });
      throw APIError.internal("Failed to cleanup workflow secrets", e);
    }
  },
);

// Health and Status APIs

/**
 * Health check for the secrets service
 */
export const healthCheck = api(
  { method: "GET", path: "/secrets/health" },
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
