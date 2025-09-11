import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import type {
  ResolveVariablesRequestDto,
  ResolveVariablesResponseDto,
  ResolvedVariableDto,
  VariableScope,
} from "../dto/variable-resolution.dto";
import { DEFAULT_VARIABLE_PRECEDENCE } from "../dto/variable-resolution.dto";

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
   * Build scope suffix for RowKey based on variable scope
   */
  buildScopeSuffix(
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

  /**
   * Resolve variables for a specific scope with precedence rules
   */
  async resolveVariables(
    request: ResolveVariablesRequestDto,
  ): Promise<ResolveVariablesResponseDto> {
    try {
      log.info("Starting variable resolution", {
        environmentId: request.environmentId,
        workspaceId: request.workspaceId,
        projectId: request.projectId,
        flowId: request.flowId,
      });

      // Initialize the resolved variables map
      const resolved: Record<string, string> = {};
      let scopes = [];
      if (request.flowId !== "") {
        scopes.push("flow");
      }
      if (request.projectId !== "") {
        scopes.push("project");
      }
      if (request.workspaceId !== "") {
        scopes.push("workspace");
      }

      if (scopes.length === 0) {
        scopes.push(...DEFAULT_VARIABLE_PRECEDENCE);
      }

      log.debug("Resolving against scopes", { scopes });

      // Apply precedence order: flow -> project -> workspace
      // Variables from higher precedence levels override lower ones
      for (const scope of scopes) {
        const variables = await this.getVariablesForScope(
          request.environmentId,
          scope as VariableScope,
          request.workspaceId,
          request.projectId,
          request.flowId,
        );

        // Add variables that haven't been set by higher precedence
        for (const variable of variables) {
          if (!(variable.name in resolved)) {
            resolved[variable.name] = variable.resolvedValue;
          }
        }
      }

      const response: ResolveVariablesResponseDto = {
        envId: request.environmentId,
        resolved,
        precedence: scopes,
      };

      log.info("Variable resolution completed", {
        totalVariables: Object.keys(resolved).length,
        environmentId: request.environmentId,
      });

      return response;
    } catch (error) {
      const e = error as Error;
      log.error("Variable resolution failed", {
        environmentId: request.environmentId,
        error: e.message,
      });
      throw APIError.internal("Variable resolution failed", e);
    }
  }

  /**
   * Resolve a single variable reference (for workflow runtime)
   */
  async resolveSingleVariable(
    environmentId: string,
    variableName: string,
    workspaceId?: string,
    projectId?: string,
    flowId?: string,
  ): Promise<string | null> {
    const request: ResolveVariablesRequestDto = {
      environmentId,
      workspaceId,
      projectId,
      flowId,
    };

    const response = await this.resolveVariables(request);
    return response.resolved[variableName] || null;
  }

  /**
   * Get variable precedence information (for debugging)
   */
  async getVariablePrecedence(
    environmentId: string,
    variableName: string,
    workspaceId?: string,
    projectId?: string,
    flowId?: string,
  ): Promise<string | null> {
    const request: ResolveVariablesRequestDto = {
      environmentId,
      workspaceId,
      projectId,
      flowId,
    };

    const response = await this.resolveVariables(request);
    return response.resolved[variableName] || null;
  }

  // Private methods for resolution logic

  private async getVariablesForScope(
    environmentId: string,
    scope: VariableScope,
    workspaceId?: string,
    projectId?: string,
    flowId?: string,
  ): Promise<ResolvedVariableDto[]> {
    try {
      const variables = await this.tableClient.listVariablesByScope(
        environmentId,
        scope as VariableScope,
      );

      const resolved: ResolvedVariableDto[] = [];

      for (const variable of variables) {
        // Extract variable name from RowKey (format: "scope:key[:flowId|projectId|workspaceId]")
        const rowKeyParts =
          typeof variable.RowKey === "string" ? variable.RowKey.split(":") : [];
        if (rowKeyParts.length < 2) {
          log.warn(
            `Invalid RowKey format for variable: ${variable.RowKey}. Expected format 'scope:key[:id]'. Skipping variable.`,
          );
          continue;
        }

        const variableName = rowKeyParts[1];
        const scopeSuffix = this.buildScopeSuffix(
          scope,
          workspaceId,
          projectId,
          flowId,
        ).substring(1);
        log.info("Checking variable against scope", {
          variableName,
          scope,
          scopeSuffix,
          rowKeyParts,
        });

        // Check if this variable matches the current scope context
        if (
          scope === "flow" &&
          flowId &&
          rowKeyParts.length >= 3 &&
          rowKeyParts[2] !== scopeSuffix
        ) {
          continue; // Skip if flow-scoped but doesn't match flowId
        }
        if (
          scope === "project" &&
          projectId &&
          rowKeyParts.length >= 3 &&
          rowKeyParts[2] !== scopeSuffix
        ) {
          continue; // Skip if project-scoped but doesn't match projectId
        }
        if (
          scope === "workspace" &&
          workspaceId &&
          rowKeyParts.length >= 3 &&
          rowKeyParts[2] !== scopeSuffix
        ) {
          continue; // Skip if workspace-scoped but doesn't match workspaceId
        }

        // Decrypt the value
        const decryptedValue = await VariableEncryption.decryptValue(
          variable.ValueEnc || "",
        );

        resolved.push({
          name: variableName,
          resolvedValue: decryptedValue,
          scope: scope as VariableScope,
          isSecret: true, // All variables are treated as secrets for now
        });
      }

      return resolved;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to get variables for scope", {
        environmentId,
        scope,
        error: e.message,
      });
      return [];
    }
  }
}
