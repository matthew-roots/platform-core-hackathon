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

export interface VariableResolutionRequest {
  organizationId: string;
  environmentId?: string;
  workItemId?: string;
  scope?: VariableScope;
  requiredVariables?: string[]; // Optional list of required variable names
}

export interface VariableResolutionResponse {
  variables: ResolvedVariable[];
  precedenceApplied: boolean;
  referencesResolved: boolean;
  totalCount: number;
  missingVariables?: string[];
}

export interface ResolveVariablesResponse {
  variables: ResolvedVariable[];
  precedence?: VariableScope[]; // Defaults to ["flow","agent","workspace"]
  precedenceApplied: boolean;
  referencesResolved: boolean;
  totalCount: number;
  missingVariables?: string[];
}

// Default precedence as specified in TDD
export const DEFAULT_VARIABLE_PRECEDENCE: VariableScope[] = ["flow", "agent", "workspace"];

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
