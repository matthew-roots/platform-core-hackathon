import { IsUUID } from "@/types/validations";

export interface ResolveVariablesRequestDto {
  environmentId: string & IsUUID;
  workspaceId?: string & IsUUID;
  projectId?: string & IsUUID;
  flowId?: string & IsUUID;
}
