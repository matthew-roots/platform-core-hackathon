// Variable resolution and precedence interfaces

export type EnvVariableScope = "workspace" | "agent" | "flow";

export type VariablePrecedenceLevel =
  | "organization"
  | "environment"
  | "workitem";

export interface ResolveVariablesRequest {
  environmentId: string;
  workspaceId?: string;
  agentId?: string;
  flowId?: string;
}

export interface ResolveVariablesResponse {
  envId: string;
  resolved: Record<string, string>; // { "API_TOKEN": "plain" }
  precedence: string[]; // ["flow","agent","workspace"]
}

// Default precedence as specified in TDD
export const DEFAULT_VARIABLE_PRECEDENCE: string[] = [
  "flow",
  "agent",
  "workspace",
];

export interface ResolvedVariable {
  name: string;
  originalValue: string;
  resolvedValue: string; // After resolving ${VAR} references
  precedenceLevel: VariablePrecedenceLevel;
  scope: EnvVariableScope;
  isSecret: boolean;
}
