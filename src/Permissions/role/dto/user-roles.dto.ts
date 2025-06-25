import { IsUUID } from "@/_shared/validations";

export interface UserRolesDto {
  userId: string & IsUUID;
  tenantId: string & IsUUID;
  roleIds: (string & IsUUID)[];
}
