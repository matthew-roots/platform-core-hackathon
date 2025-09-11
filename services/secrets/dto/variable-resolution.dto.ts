// Variable resolution and precedence DTOs

export type VariableScope = "environment" | "workspace" | "project" | "flow";

export interface ResolveVariablesRequestDto {
  environmentId: string;
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
}

export interface ResolveVariablesResponseDto {
  envId: string;
  resolved: Record<string, ResolvedVariableDto>; // { "API_TOKEN": "plain" }
  precedence: string[]; // ["flow","project","workspace"]
}

// Default precedence as specified in TDD
export const DEFAULT_VARIABLE_PRECEDENCE: string[] = [
  "flow",
  "project",
  "workspace",
  "environment",
];

export interface ResolvedVariableDto {
  varId: string;
  name: string;
  resolvedValue: string; // After resolving ${VAR} references
  resolvedScope: VariableScope;
  resolvedScopeId?: string; // workspaceId, projectId, or flowId based on scope
  isSecret: boolean;
}
