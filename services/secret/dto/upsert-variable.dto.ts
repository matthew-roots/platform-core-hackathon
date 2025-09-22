import { IsUUID } from "@/types/validations";
import { MaxLen, MinLen } from "encore.dev/validate";
import type { VariableScope } from "./variable-scope.dto";

export interface UpsertVariableRequestDto {
  environmentId: string & IsUUID;
  scope: VariableScope;
  key: string & (MinLen<1> & MaxLen<100>);
  value: string & MaxLen<10000>;
  workspaceId?: string & IsUUID;
  projectId?: string & IsUUID;
  flowId?: string & IsUUID;
}
