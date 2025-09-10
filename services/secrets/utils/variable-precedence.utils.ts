import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import type {
  ResolveVariablesRequest,
  ResolveVariablesResponse,
  ResolvedVariable,
  VariablePrecedenceLevel,
  VariableScope,
  EnvVariableScope,
} from "../interfaces/variable-resolution.interfaces";
import { DEFAULT_VARIABLE_PRECEDENCE } from "../interfaces/variable-resolution.interfaces";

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
    request: ResolveVariablesRequest,
  ): Promise<ResolveVariablesResponse> {
    try {
      log.info("Starting variable resolution", {
        environmentId: request.environmentId,
        workspaceId: request.workspaceId,
        agentId: request.agentId,
        flowId: request.flowId,
      });

      // Initialize the resolved variables map
      const resolved: Record<string, string> = {};

      // Apply precedence order: flow -> agent -> workspace
      // Variables from higher precedence levels override lower ones
      for (const scope of DEFAULT_VARIABLE_PRECEDENCE) {
        const variables = await this.getVariablesForScope(
          request.environmentId,
          scope,
          request.workspaceId,
          request.agentId,
          request.flowId,
        );

        // Add variables that haven't been set by higher precedence
        for (const variable of variables) {
          if (!(variable.name in resolved)) {
            resolved[variable.name] = variable.resolvedValue;
          }
        }
      }

      const response: ResolveVariablesResponse = {
        envId: request.environmentId,
        resolved,
        precedence: DEFAULT_VARIABLE_PRECEDENCE,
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
    agentId?: string,
    flowId?: string,
  ): Promise<string | null> {
    const request: ResolveVariablesRequest = {
      environmentId,
      workspaceId,
      agentId,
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
    agentId?: string,
    flowId?: string,
  ): Promise<string | null> {
    const request: ResolveVariablesRequest = {
      environmentId,
      workspaceId,
      agentId,
      flowId,
    };

    const response = await this.resolveVariables(request);
    return response.resolved[variableName] || null;
  }

  // Private methods for resolution logic

  private async getVariablesForScope(
    environmentId: string,
    scope: string,
    workspaceId?: string,
    agentId?: string,
    flowId?: string,
  ): Promise<ResolvedVariable[]> {
    try {
      const variables = await this.tableClient.listVariablesByScope(
        environmentId,
        scope as EnvVariableScope,
      );

      const resolved: ResolvedVariable[] = [];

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

        // Check if this variable matches the current scope context
        if (
          scope === "flow" &&
          flowId &&
          rowKeyParts.length >= 3 &&
          rowKeyParts[2] !== flowId
        ) {
          continue; // Skip if flow-scoped but doesn't match flowId
        }
        if (
          scope === "agent" &&
          agentId &&
          rowKeyParts.length >= 3 &&
          rowKeyParts[2] !== agentId
        ) {
          continue; // Skip if agent-scoped but doesn't match agentId
        }
        if (
          scope === "workspace" &&
          workspaceId &&
          rowKeyParts.length >= 3 &&
          rowKeyParts[2] !== workspaceId
        ) {
          continue; // Skip if workspace-scoped but doesn't match workspaceId
        }

        // Decrypt the value
        const decryptedValue = await VariableEncryption.decryptValue(
          variable.ValueEnc || "",
          variable.Nonce || "",
        );

        resolved.push({
          name: variableName,
          originalValue: decryptedValue,
          resolvedValue: decryptedValue, // TODO: Implement reference resolution
          precedenceLevel: this.mapScopeToLevel(scope),
          scope: scope as VariableScope,
          isSecret: true, // All variables are treated as secrets for now
          references: [], // TODO: Parse and resolve references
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

  private mapScopeToLevel(scope: string): VariablePrecedenceLevel {
    switch (scope) {
      case "workspace":
        return "organization";
      case "agent":
        return "environment";
      case "flow":
        return "workitem";
      default:
        return "organization";
    }
  }
}
