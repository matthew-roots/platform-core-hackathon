import { IsUUID } from "@/types/validations";

export interface UserProjectDto {
  userId: string & IsUUID;
  organizationId: string & IsUUID;
  projectId: string & IsUUID;
}
