import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { AzureTableStorageClient } from "./utils/azure-table-client.utils";
import { VariablePrecedenceResolver } from "./utils/variable-precedence.utils";
import { K8sSecretsManager } from "./utils/k8s-secrets-manager.utils";
import { VariableEncryption } from "./utils/azure-encryption.utils";
import type {
  EnvironmentEntity,
  EnvVariableEntity,
} from "./interfaces/azure-table.interfaces";
import type { ResolveVariablesRequest } from "./interfaces/variable-resolution.interfaces";

/**
 * Secrets Domain Service
 *
 * Handles business logic for secrets and environment variables management,
 * including validation, encryption, and lifecycle operations.
 */
export class SecretsService {
  private tableClient: AzureTableStorageClient;
  private precedenceResolver: VariablePrecedenceResolver;
  private secretsManager: K8sSecretsManager;

  constructor() {
    this.tableClient = new AzureTableStorageClient();
    this.precedenceResolver = new VariablePrecedenceResolver();
    this.secretsManager = new K8sSecretsManager();
  }

  // Environment Management

  async createEnvironment(
    environmentId: string,
    name: string,
    createdBy: string,
  ): Promise<EnvironmentEntity> {
    // Validate environment ID format
    if (!this.isValidEnvironmentId(environmentId)) {
      throw APIError.invalidArgument("Invalid environment ID format");
    }

    // Check if environment already exists
    const existing = await this.tableClient.getEnvironment(environmentId);
    if (existing) {
      throw APIError.alreadyExists(
        `Environment ${environmentId} already exists`,
      );
    }

    const environment: EnvironmentEntity = {
      PartitionKey: "ENV",
      RowKey: environmentId,
      Name: name,
      CreatedBy: createdBy,
      CreatedAt: new Date(),
    };

    return await this.tableClient.createEnvironment(environment);
  }

  async getEnvironment(
    environmentId: string,
  ): Promise<EnvironmentEntity | null> {
    return await this.tableClient.getEnvironment(environmentId);
  }

  async listEnvironments(): Promise<EnvironmentEntity[]> {
    return await this.tableClient.listEnvironments();
  }

  // Variable Management

  async createOrUpdateVariable(
    environmentId: string,
    scope: "workspace" | "agent" | "flow",
    key: string,
    value: string,
    createdBy: string,
    options?: {
      workspaceId?: string;
      agentId?: string;
      flowId?: string;
      isSecret?: boolean;
    },
  ): Promise<EnvVariableEntity> {
    // Validate that environment exists
    const environment = await this.getEnvironment(environmentId);
    if (!environment) {
      throw APIError.notFound(`Environment ${environmentId} not found`);
    }

    // Validate variable key format
    if (!this.isValidVariableKey(key)) {
      throw APIError.invalidArgument(
        "Invalid variable key format. Must be uppercase letters, numbers, and underscores only",
      );
    }

    // Validate value is not empty
    if (!value || value.trim().length === 0) {
      throw APIError.invalidArgument("Variable value cannot be empty");
    }

    // Validate scope-specific requirements
    this.validateScopeRequirements(scope, options);

    // Encrypt the variable value
    const { encryptedValue, nonce } =
      await VariableEncryption.encryptValue(value);

    // Create the variable entity
    const scopeSuffix = this.buildScopeSuffix(scope, options);
    const variable: EnvVariableEntity = {
      PartitionKey: environmentId,
      RowKey: `${scope}:${key}${scopeSuffix}`,
      Scope: scope,
      WorkspaceId: options?.workspaceId,
      AgentId: options?.agentId,
      FlowId: options?.flowId,
      ValueEnc: encryptedValue,
      Nonce: nonce,
      Version: 1,
      CreatedBy: createdBy,
      CreatedAt: new Date(),
    };

    const result = await this.tableClient.upsertVariable(variable);

    log.info("Variable created/updated", {
      environmentId,
      key,
      scope,
      version: result.Version,
    });

    return result;
  }

  async getVariable(
    environmentId: string,
    scope: "workspace" | "agent" | "flow",
    key: string,
    options?: {
      workspaceId?: string;
      agentId?: string;
      flowId?: string;
    },
  ): Promise<{ variable: EnvVariableEntity; decryptedValue: string } | null> {
    const variable = await this.tableClient.getVariable(
      environmentId,
      scope,
      key,
    );
    if (!variable) {
      return null;
    }

    // Decrypt the value
    const decryptedValue = await VariableEncryption.decryptValue(
      variable.ValueEnc,
      variable.Nonce,
    );

    return { variable, decryptedValue };
  }

  async deleteVariable(
    environmentId: string,
    scope: "workspace" | "agent" | "flow",
    key: string,
    options?: {
      workspaceId?: string;
      agentId?: string;
      flowId?: string;
    },
  ): Promise<boolean> {
    try {
      await this.tableClient.deleteVariable(environmentId, scope, key);

      log.info("Variable deleted", {
        environmentId,
        key,
        scope,
      });

      return true;
    } catch (error) {
      log.error("Failed to delete variable", {
        environmentId,
        key,
        scope,
        error: (error as Error).message,
      });
      return false;
    }
  }

  // Variable Resolution and Runtime

  async resolveVariablesForRuntime(
    environmentId: string,
    workItemId?: string,
    requiredVariables?: string[],
  ): Promise<Record<string, string>> {
    const request: ResolveVariablesRequest = {
      environmentId,
      workspaceId: "ENV", // Use "ENV" as default workspace since we no longer partition by organization
      flowId: workItemId,
    };

    const response = await this.precedenceResolver.resolveVariables(request);

    // The resolved field already contains the key-value pairs
    const runtimeVariables: Record<string, string> = { ...response.resolved };

    // Filter out secrets if needed (this may need to be implemented differently
    // since the new interface doesn't expose isSecret flag directly)

    // Check if all required variables are present
    if (requiredVariables && requiredVariables.length > 0) {
      const missing = requiredVariables.filter(
        (varName) => !(varName in runtimeVariables),
      );

      if (missing.length > 0) {
        throw new Error(`Missing required variables: ${missing.join(", ")}`);
      }
    }

    return runtimeVariables;
  }

  async injectSecretsForWorkflow(
    workItemId: string,
    environmentId: string,
  ): Promise<string> {
    // Resolve all variables (including secrets) for the workflow
    const request: ResolveVariablesRequest = {
      environmentId,
      workspaceId: "ENV", // Use "ENV" as default workspace since we no longer partition by organization
      flowId: workItemId,
    };

    const response = await this.precedenceResolver.resolveVariables(request);

    // The resolved field already contains the key-value pairs
    const secretVariables: Record<string, string> = { ...response.resolved };

    // Inject as Kubernetes secrets
    const secretName = await this.secretsManager.injectWorkflowSecrets({
      workItemId,
      secretName: `workflow-${workItemId}`,
      environmentId,
      variables: secretVariables,
    });

    log.info("Secrets injected for workflow", {
      workItemId,
      environmentId,
      secretName,
      variableCount: Object.keys(secretVariables).length,
    });

    return secretName;
  }

  // Validation helpers

  private isValidEnvironmentId(id: string): boolean {
    return (
      /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(id) &&
      id.length >= 3 &&
      id.length <= 50
    );
  }

  private isValidVariableKey(key: string): boolean {
    return (
      /^[A-Z][A-Z0-9_]*$/.test(key) && key.length >= 2 && key.length <= 100
    );
  }

  private validateScopeRequirements(
    scope: "workspace" | "agent" | "flow",
    options?: {
      workspaceId?: string;
      agentId?: string;
      flowId?: string;
    },
  ): void {
    switch (scope) {
      case "agent":
        if (!options?.agentId) {
          throw APIError.invalidArgument(
            "agentId is required for agent-scoped variables",
          );
        }
        break;
      case "flow":
        if (!options?.flowId) {
          throw APIError.invalidArgument(
            "flowId is required for flow-scoped variables",
          );
        }
        break;
      case "workspace":
        // No additional requirements for workspace scope
        break;
    }
  }

  private buildScopeSuffix(
    scope: "workspace" | "agent" | "flow",
    options?: {
      workspaceId?: string;
      agentId?: string;
      flowId?: string;
    },
  ): string {
    switch (scope) {
      case "workspace":
        return "";
      case "agent":
        return `:${options?.agentId}`;
      case "flow":
        return `:${options?.flowId}`;
      default:
        return "";
    }
  }
}
