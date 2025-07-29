import { IsUUID } from "@/types/validations";

export interface UserRolesDto {
  userId: string & IsUUID;
  tenantId: string & IsUUID;
  roleIds: (string & IsUUID)[];
}
