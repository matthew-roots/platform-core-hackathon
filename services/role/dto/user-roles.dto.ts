import { IsUUID } from "@/types/validations";

export interface UserRolesDto {
  userId: string & IsUUID;
  organizationId: string & IsUUID;
  roleIds: (string & IsUUID)[];
}
