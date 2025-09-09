import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import type {
  VariableResolutionRequest,
  VariableResolutionResponse,
  ResolvedVariable,
  VariablePrecedenceLevel,
  VariableScope,
  VariableReference,
} from "../interfaces/variable-resolution.interfaces";
import type { EnvVariableEntity } from "../interfaces/azure-table.interfaces";
import { AzureTableStorageClient } from "./azure-table-client.utils";
import { VariableEncryption } from "./azure-encryption.utils";

/**
 * Variable Precedence Resolution Utility
 *
 * Handles server-side resolution of secrets and environment variables with precedence rules:
 * 1. Work Item specific variables (highest precedence)
 * 2. Environment specific variables
 * 3. Organization-wide variables (lowest precedence)
 *
 * Supports variable references like ${OTHER_VAR} with circular dependency detection
 */
export class VariablePrecedenceResolver {
  private tableClient: AzureTableStorageClient;

  constructor() {
    this.tableClient = new AzureTableStorageClient();
  }

  /**
   * Resolve variables for a specific scope with precedence rules
   */
  async resolveVariables(
    request: VariableResolutionRequest,
  ): Promise<VariableResolutionResponse> {
    try {
      log.info("Starting variable resolution", {
        organizationId: request.organizationId,
        environmentId: request.environmentId,
        workItemId: request.workItemId,
        scope: request.scope,
      });

      // Collect variables from all precedence levels
      const allVariables = await this.collectVariablesByPrecedence(request);

      // Apply precedence rules and resolve references
      const resolvedVariables = await this.applyPrecedenceAndResolveReferences(
        allVariables,
        request.organizationId,
      );

      // Filter by requested scope if specified
      const filteredVariables = this.filterByScope(
        resolvedVariables,
        request.scope,
      );

      const response: VariableResolutionResponse = {
        variables: filteredVariables,
        precedenceApplied: true,
        referencesResolved: true,
        totalCount: filteredVariables.length,
      };

      log.info("Variable resolution completed", {
        totalVariables: response.totalCount,
        organizationId: request.organizationId,
      });

      return response;
    } catch (error) {
      const e = error as Error;
      log.error("Variable resolution failed", {
        organizationId: request.organizationId,
        error: e.message,
      });
      throw APIError.internal("Variable resolution failed", e);
    }
  }

  /**
   * Resolve a single variable reference (for workflow runtime)
   */
  async resolveSingleVariable(
    organizationId: string,
    variableName: string,
    environmentId?: string,
    workItemId?: string,
  ): Promise<string | null> {
    const request: VariableResolutionRequest = {
      organizationId,
      environmentId,
      workItemId,
      scope: "runtime",
    };

    const response = await this.resolveVariables(request);
    const variable = response.variables.find((v) => v.name === variableName);

    return variable?.resolvedValue || null;
  }

  /**
   * Get variable precedence information (for debugging)
   */
  async getVariablePrecedence(
    organizationId: string,
    variableName: string,
    environmentId?: string,
    workItemId?: string,
  ): Promise<ResolvedVariable | null> {
    const request: VariableResolutionRequest = {
      organizationId,
      environmentId,
      workItemId,
      scope: "all",
    };

    const response = await this.resolveVariables(request);
    return response.variables.find((v) => v.name === variableName) || null;
  }

  // Private methods for resolution logic

  private async collectVariablesByPrecedence(
    request: VariableResolutionRequest,
  ): Promise<Map<VariablePrecedenceLevel, EnvVariableEntity[]>> {
    const variablesByPrecedence = new Map<
      VariablePrecedenceLevel,
      EnvVariableEntity[]
    >();

    // Environment-specific variables
    if (request.environmentId) {
      // Get workspace-level variables (organization equivalent)
      const workspaceVariables = await this.tableClient.listVariablesByScope(
        request.environmentId,
        "workspace",
      );
      variablesByPrecedence.set("organization", workspaceVariables);

      // Get agent-level variables (environment equivalent)
      const agentVariables = await this.tableClient.listVariablesByScope(
        request.environmentId,
        "agent",
      );
      variablesByPrecedence.set("environment", agentVariables);

      // Get flow-level variables (workitem equivalent)
      const flowVariables = await this.tableClient.listVariablesByScope(
        request.environmentId,
        "flow",
      );
      variablesByPrecedence.set("workitem", flowVariables);
    }

    return variablesByPrecedence;
  }

  private async applyPrecedenceAndResolveReferences(
    variablesByPrecedence: Map<VariablePrecedenceLevel, EnvVariableEntity[]>,
    organizationId: string,
  ): Promise<ResolvedVariable[]> {
    // Create a map of final variables (highest precedence wins)
    const finalVariables = new Map<
      string,
      { entity: EnvVariableEntity; precedence: VariablePrecedenceLevel }
    >();

    // Apply precedence: organization -> environment -> workitem (later overwrites earlier)
    const precedenceOrder: VariablePrecedenceLevel[] = [
      "organization",
      "environment",
      "workitem",
    ];

    for (const level of precedenceOrder) {
      const variables = variablesByPrecedence.get(level) || [];
      for (const variable of variables) {
        // Extract variable name from RowKey (format: "scope:key[:flowId|agentId|workspaceId]")
        const rowKeyParts =
          typeof variable.RowKey === "string" ? variable.RowKey.split(":") : [];
        if (rowKeyParts.length < 2) {
          log.warn(
            `Invalid RowKey format for variable: ${variable.RowKey}. Expected format 'scope:key[:id]'. Skipping variable.`,
          );
          continue;
        }
        const variableName = rowKeyParts[1];
        finalVariables.set(variableName, {
          entity: variable,
          precedence: level,
        });
      }
    }

    // Convert to resolved variables and decrypt values
    const resolvedVariables: ResolvedVariable[] = [];
    for (const [variableName, { entity, precedence }] of finalVariables) {
      const decryptedValue = await VariableEncryption.decryptValue(
        entity.ValueEnc,
        entity.Nonce,
        organizationId,
      );

      // Determine if this is a secret based on naming convention or scope
      const isSecret =
        variableName.includes("SECRET") ||
        variableName.includes("PASSWORD") ||
        variableName.includes("TOKEN");

      resolvedVariables.push({
        name: variableName,
        originalValue: decryptedValue,
        resolvedValue: decryptedValue, // Will be updated during reference resolution
        precedenceLevel: precedence,
        scope: entity.Scope as VariableScope,
        isSecret: isSecret,
        references: this.extractReferences(decryptedValue),
      });
    }

    // Resolve variable references
    await this.resolveVariableReferences(resolvedVariables);

    return resolvedVariables;
  }

  private extractReferences(value: string): VariableReference[] {
    const references: VariableReference[] = [];
    const referencePattern = /\$\{([A-Z_][A-Z0-9_]*)\}/g;
    let match;

    while ((match = referencePattern.exec(value)) !== null) {
      references.push({
        variableName: match[1],
        fullMatch: match[0],
        startIndex: match.index,
        endIndex: match.index + match[0].length,
      });
    }

    return references;
  }

  private async resolveVariableReferences(
    variables: ResolvedVariable[],
  ): Promise<void> {
    const variableMap = new Map<string, ResolvedVariable>();
    for (const variable of variables) {
      variableMap.set(variable.name, variable);
    }

    // Resolve references using topological sort to handle dependencies
    const resolved = new Set<string>();
    const resolving = new Set<string>();

    const resolveVariable = (variable: ResolvedVariable): string => {
      if (resolved.has(variable.name)) {
        return variable.resolvedValue;
      }

      if (resolving.has(variable.name)) {
        // Circular dependency detected
        log.warn("Circular dependency detected in variable references", {
          variableName: variable.name,
          chain: Array.from(resolving),
        });
        return variable.originalValue; // Fall back to original value
      }

      resolving.add(variable.name);

      let resolvedValue = variable.originalValue;

      // Replace each reference
      for (const ref of variable.references) {
        const referencedVariable = variableMap.get(ref.variableName);
        if (referencedVariable) {
          const referencedValue = resolveVariable(referencedVariable);
          resolvedValue = resolvedValue.replace(ref.fullMatch, referencedValue);
        } else {
          log.warn("Variable reference not found", {
            variableName: variable.name,
            referencedVariable: ref.variableName,
          });
          // Keep the reference as-is if not found
        }
      }

      variable.resolvedValue = resolvedValue;
      resolving.delete(variable.name);
      resolved.add(variable.name);

      return resolvedValue;
    };

    // Resolve all variables
    for (const variable of variables) {
      resolveVariable(variable);
    }
  }

  private filterByScope(
    variables: ResolvedVariable[],
    scope?: VariableScope,
  ): ResolvedVariable[] {
    if (!scope || scope === "all") {
      return variables;
    }

    if (scope === "runtime") {
      // Runtime scope includes all non-secret variables
      return variables.filter((v) => !v.isSecret);
    }

    return variables.filter((v) => v.scope === scope);
  }
}
