import { IsUUID } from "@/_shared/validations";

export interface UserProjectsDto {
  userId: string & IsUUID;
  tenantId: string & IsUUID;
  projectId: string & IsUUID;
}
