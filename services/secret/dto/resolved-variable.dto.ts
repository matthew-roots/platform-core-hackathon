import { IsUUID } from "@/types/validations";
import type { VariableScope } from "./variable-scope.dto";

export interface ResolvedVariableDto {
  name: string;
  resolvedValue: string; // After resolving ${VAR} references
  resolvedScope: VariableScope;
  resolvedScopeId?: string & IsUUID; // workspaceId, projectId, or flowId based on scope
  isSecret: boolean;
  resolvedVersion: number;
}
