import { IsUUID } from "@/types/validations";
import type { VariableScope } from "./variable-scope.dto";

export interface UpsertVariableRequestDto {
  environmentId: string & IsUUID;
  scope: VariableScope;
  key: string;
  value: string;
  workspaceId?: string & IsUUID;
  projectId?: string & IsUUID;
  flowId?: string & IsUUID;
  createdBy: string & IsUUID;
}
