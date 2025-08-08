import { IsUUID } from "@roots-ai/platform-types/validations";

export interface UserProjectDto {
  userId: string & IsUUID;
  tenantId: string & IsUUID;
  projectId: string & IsUUID;
}
