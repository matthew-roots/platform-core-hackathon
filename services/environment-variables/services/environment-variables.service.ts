import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { AzureTableStorageClient } from "../utils/azure-table-client.utils";
import { VariablePrecedenceResolver } from "../utils/variable-precedence.utils";
import { K8sSecretsManager } from "../utils/k8s-secrets-manager.utils";
import { VariableEncryption } from "../utils/azure-encryption.utils";
import type {
  EnvVariableEntity,
  OrganizationEntity,
  EnvironmentEntity,
} from "../interfaces/azure-table.interfaces";
import type { VariableResolutionRequest } from "../interfaces/variable-resolution.interfaces";

/**
 * Environment Variables Domain Service
 *
 * Handles business logic for environment variables management,
 * including validation, encryption, and lifecycle operations.
 */
export class EnvironmentVariablesService {
  private tableClient: AzureTableStorageClient;
  private precedenceResolver: VariablePrecedenceResolver;
  private secretsManager: K8sSecretsManager;

  constructor() {
    this.tableClient = new AzureTableStorageClient();
    this.precedenceResolver = new VariablePrecedenceResolver();
    this.secretsManager = new K8sSecretsManager();
  }

  // Organization Management

  async createOrganization(
    organizationId: string,
    name: string,
  ): Promise<OrganizationEntity> {
    // Validate organization ID format
    if (!this.isValidOrganizationId(organizationId)) {
      throw APIError.invalidArgument("Invalid organization ID format");
    }

    // Check if organization already exists
    const existing = await this.tableClient.getOrganization(organizationId);
    if (existing) {
      throw APIError.alreadyExists(
        `Organization ${organizationId} already exists`,
      );
    }

    const organization: OrganizationEntity = {
      PartitionKey: "ORG",
      RowKey: organizationId,
      Name: name,
      EncryptionKeyRef: `org-key-${organizationId}`,
      CreatedAt: new Date(),
    };

    return await this.tableClient.createOrganization(organization);
  }

  async getOrganization(
    organizationId: string,
  ): Promise<OrganizationEntity | null> {
    return await this.tableClient.getOrganization(organizationId);
  }

  // Environment Management

  async createEnvironment(
    organizationId: string,
    environmentId: string,
    name: string,
    createdBy: string,
    description?: string,
  ): Promise<EnvironmentEntity> {
    // Validate that organization exists
    const organization = await this.getOrganization(organizationId);
    if (!organization) {
      throw APIError.notFound(`Organization ${organizationId} not found`);
    }

    // Validate environment ID format
    if (!this.isValidEnvironmentId(environmentId)) {
      throw APIError.invalidArgument("Invalid environment ID format");
    }

    // Check if environment already exists
    const existing = await this.tableClient.getEnvironment(
      organizationId,
      environmentId,
    );
    if (existing) {
      throw APIError.alreadyExists(
        `Environment ${environmentId} already exists in organization ${organizationId}`,
      );
    }

    const environment: EnvironmentEntity = {
      PartitionKey: organizationId,
      RowKey: environmentId,
      Name: name,
      Description: description,
      CreatedBy: createdBy,
      CreatedAt: new Date(),
    };

    return await this.tableClient.createEnvironment(environment);
  }

  async getEnvironment(
    organizationId: string,
    environmentId: string,
  ): Promise<EnvironmentEntity | null> {
    return await this.tableClient.getEnvironment(organizationId, environmentId);
  }

  async listEnvironments(organizationId: string): Promise<EnvironmentEntity[]> {
    return await this.tableClient.listEnvironments(organizationId);
  }

  // Variable Management

  async createOrUpdateVariable(
    organizationId: string,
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
    const environment = await this.getEnvironment(
      organizationId,
      environmentId,
    );
    if (!environment) {
      throw APIError.notFound(
        `Environment ${environmentId} not found in organization ${organizationId}`,
      );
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
    const { encryptedValue, nonce } = await VariableEncryption.encryptValue(
      value,
      organizationId,
    );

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
      organizationId,
      environmentId,
      key,
      scope,
      version: result.Version,
    });

    return result;
  }

  async getVariable(
    organizationId: string,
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
      organizationId,
    );

    return { variable, decryptedValue };
  }

  async deleteVariable(
    organizationId: string,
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
        organizationId,
        environmentId,
        key,
        scope,
      });

      return true;
    } catch (error) {
      log.error("Failed to delete variable", {
        organizationId,
        environmentId,
        key,
        scope,
        error: (error as Error).message,
      });
      return false;
    }
  }

  // Variable Resolution and Runtime

  async resolveVariablesForWorkflow(
    organizationId: string,
    environmentId: string,
    workItemId?: string,
    requiredVariables?: string[],
  ): Promise<Record<string, string>> {
    const request: VariableResolutionRequest = {
      organizationId,
      environmentId,
      workItemId,
      scope: "runtime",
      requiredVariables,
    };

    const response = await this.precedenceResolver.resolveVariables(request);

    // Convert to simple key-value pairs for runtime use
    const runtimeVariables: Record<string, string> = {};
    for (const variable of response.variables) {
      // Only include non-secret variables in runtime resolution
      if (!variable.isSecret) {
        runtimeVariables[variable.name] = variable.resolvedValue;
      }
    }

    // Check if all required variables are present
    if (requiredVariables && requiredVariables.length > 0) {
      const missing = requiredVariables.filter(
        (key) => !(key in runtimeVariables),
      );
      if (missing.length > 0) {
        log.warn("Required variables missing from resolution", {
          organizationId,
          environmentId,
          missing,
        });
        // Could throw an error here or return partial results based on requirements
      }
    }

    return runtimeVariables;
  }

  async injectSecretsForWorkflow(
    workItemId: string,
    environmentId: string,
    organizationId: string,
  ): Promise<string> {
    // Resolve all variables (including secrets) for the workflow
    const request: VariableResolutionRequest = {
      organizationId,
      environmentId,
      workItemId,
      scope: "all",
    };

    const response = await this.precedenceResolver.resolveVariables(request);

    // Convert to key-value pairs for secret injection
    const secretVariables: Record<string, string> = {};
    for (const variable of response.variables) {
      secretVariables[variable.name] = variable.resolvedValue;
    }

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

  private isValidOrganizationId(id: string): boolean {
    return (
      /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(id) &&
      id.length >= 3 &&
      id.length <= 50
    );
  }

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
