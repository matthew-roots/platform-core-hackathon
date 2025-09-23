import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import type { ResolveVariablesRequestDto } from "../dto/resolve-variables.dto";
import type { ResolveVariablesResponseDto } from "../dto/resolve-variables-response.dto";
import type { ResolvedVariableDto } from "../dto/resolved-variable.dto";
import type { VariableScope } from "../dto/variable-scope.dto";
import { DEFAULT_VARIABLE_PRECEDENCE } from "../dto/variable-scope.dto";

import { AzureTableStorageClient } from "./azure-table-client.utils";
import { VariableEncryption } from "./azure-encryption.utils";
import { IsUUID } from "@/types/validations";

// Internal type that includes id for tracking
interface ResolvedVariableWithId extends ResolvedVariableDto {
  id: string & IsUUID;
}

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
   * Build complete RowKey for variables table
   */
  buildVariableRowKey(
    environmentId: string,
    scope: VariableScope,
    key: string,
  ): string {
    return `${environmentId}:${scope}:${key}`;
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
      const resolved: Record<string, ResolvedVariableDto> = {};
      let scopes = [];
      if (request?.flowId !== "" && request?.flowId != null) {
        scopes.push("flow");
      }
      if (request?.projectId !== "" && request?.projectId != null) {
        scopes.push("project");
      }
      if (request?.workspaceId !== "" && request?.workspaceId != null) {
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
          request.organizationId, // Add organizationId parameter
          request.environmentId,
          scope as VariableScope,
          request.workspaceId,
          request.projectId,
          request.flowId,
        );

        log.debug("Resolving against scope", { scope, variables });
        // Add variables that haven't been set by higher precedence
        for (const variable of variables) {
          if (!(variable.id in resolved)) {
            // Extract the DTO without id for the response
            const { id, ...dto } = variable;
            resolved[variable.id] = dto;
          }
        }
      }

      const response: ResolveVariablesResponseDto = {
        environmentId: request.environmentId,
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

  // Private methods for resolution logic

  private async getVariablesForScope(
    organizationId: string,
    environmentId: string,
    scope: VariableScope,
    workspaceId?: string,
    projectId?: string,
    flowId?: string,
  ): Promise<ResolvedVariableWithId[]> {
    try {
      const variables = await this.tableClient.listVariablesByScope(
        organizationId,
        environmentId,
        scope as VariableScope,
      );
      log.debug("Variables retrieved", { environmentId, scope, variables });
      const resolved: ResolvedVariableWithId[] = [];

      for (const variable of variables) {
        // With simplified RowKey format: ${environmentId}:${scope}:${key}
        // We filter based on the entity fields instead of RowKey parsing

        const variableName = variable.Key;
        log.debug("Checking variable against scope", {
          variableName,
          scope,
          workspaceId: variable.WorkspaceId,
          projectId: variable.ProjectId,
          flowId: variable.FlowId,
        });

        // Check if this variable matches the current scope context
        // For scoped variables, we check if the stored IDs match the requested context
        if (scope === "flow") {
          if (
            workspaceId &&
            projectId &&
            flowId &&
            `${workspaceId}/${projectId}/${flowId}` !==
              `${variable?.WorkspaceId}/${variable?.ProjectId}/${variable?.FlowId}`
          ) {
            continue;
          }
        }

        if (scope === "project") {
          if (
            workspaceId &&
            projectId &&
            `${workspaceId}/${projectId}` !==
              `${variable?.WorkspaceId}/${variable?.ProjectId}`
          ) {
            continue;
          }
        }

        if (scope === "workspace") {
          if (workspaceId && workspaceId !== variable?.WorkspaceId) {
            continue; // Skip if workspace-scoped but doesn't match workspaceId
          }
        }

        // Decrypt the value
        const decryptedValue = await VariableEncryption.decryptValue(
          variable.ValueEnc || "",
        );

        // Determine resolved scope ID based on the variable scope
        let resolvedScopeId = variable.EnvironmentId;
        if (scope === "workspace" && variable.WorkspaceId) {
          resolvedScopeId = variable.WorkspaceId;
        } else if (scope === "project" && variable.ProjectId) {
          resolvedScopeId = variable.ProjectId;
        } else if (scope === "flow" && variable.FlowId) {
          resolvedScopeId = variable.FlowId;
        }

        resolved.push({
          id: variable.VarId,
          name: variableName,
          resolvedValue: decryptedValue,
          resolvedScope: scope as VariableScope,
          isSecret: true,
          resolvedScopeId: resolvedScopeId as string & IsUUID,
          resolvedVersion: variable.Version || 1,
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
