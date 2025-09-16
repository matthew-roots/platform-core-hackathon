export type VariableScope = "environment" | "workspace" | "project" | "flow";

// Default precedence as specified in TDD
export const DEFAULT_VARIABLE_PRECEDENCE: string[] = [
  "flow",
  "project",
  "workspace",
  "environment",
];
