// Variable resolution and precedence interfaces

export type VariableScope =
  | "organization"
  | "environment"
  | "workitem"
  | "runtime"
  | "workspace"
  | "agent"
  | "flow"
  | "all";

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

export interface VariableResolutionResponse {
  variables: ResolvedVariable[];
  precedenceApplied: boolean;
  referencesResolved: boolean;
  totalCount: number;
  missingVariables?: string[];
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
  scope: VariableScope;
  isSecret: boolean;
  references: VariableReference[];
}

export interface VariableReference {
  variableName: string;
  fullMatch: string; // e.g., "${OTHER_VAR}"
  startIndex: number;
  endIndex: number;
}

export interface VariablePrecedenceMetadata {
  key: string;
  value: string;
  scope: VariablePrecedenceLevel;
  sourceId?: string; // organizationId, environmentId, or workItemId
  overriddenBy?: string[]; // Which scopes overrode this value
}

// Variable precedence algorithm configuration
export interface PrecedenceConfig {
  order: VariablePrecedenceLevel[]; // Default: ["organization", "environment", "workitem"]
  allowOverrides: boolean; // Whether higher precedence overrides lower
}
