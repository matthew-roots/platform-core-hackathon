// Variable resolution and precedence DTOs

export type VariableScope = "workspace" | "project" | "flow";

export interface ResolveVariablesRequestDto {
  environmentId: string;
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
}

export interface ResolveVariablesResponseDto {
  envId: string;
  resolved: Record<string, string>; // { "API_TOKEN": "plain" }
  precedence: string[]; // ["flow","project","workspace"]
}

// Default precedence as specified in TDD
export const DEFAULT_VARIABLE_PRECEDENCE: string[] = [
  "flow",
  "project",
  "workspace",
];

export interface ResolvedVariableDto {
  name: string;
  originalValue: string;
  resolvedValue: string; // After resolving ${VAR} references
  scope: VariableScope;
  isSecret: boolean;
}
