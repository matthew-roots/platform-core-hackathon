import { IsUUID } from "@/types/validations";

export interface ResolveVariablesRequestDto {
  tenantId: string & IsUUID;
  environmentId: string & IsUUID;
  workspaceId?: string & IsUUID;
  projectId?: string & IsUUID;
  flowId?: string & IsUUID;
}
