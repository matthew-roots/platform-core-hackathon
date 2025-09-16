import { IsUUID } from "@/types/validations";
import type { VariableScope } from "./variable-scope.dto";

export interface VariableResponseDto {
  varId: string & IsUUID;
  scope: VariableScope;
  key: string;
  workspaceId?: string & IsUUID;
  projectId?: string & IsUUID;
  flowId?: string & IsUUID;
  createdBy: string & IsUUID;
  success: boolean;
  version: number;
}
