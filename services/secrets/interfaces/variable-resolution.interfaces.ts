// Variable resolution and precedence interfaces

export type EnvVariableScope = "workspace" | "project" | "flow";

export interface ResolveVariablesRequest {
  environmentId: string;
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
}

export interface ResolveVariablesResponse {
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

export interface ResolvedVariable {
  name: string;
  originalValue: string;
  resolvedValue: string; // After resolving ${VAR} references
  scope: EnvVariableScope;
  isSecret: boolean;
}
