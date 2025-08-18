import { IsUUID } from "@roots-ai/platform-types/validations";

export interface UserRolesDto {
  userId: string & IsUUID;
  tenantId: string & IsUUID;
  roleIds: (string & IsUUID)[];
}
