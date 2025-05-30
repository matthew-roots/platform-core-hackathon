import { IsUUID } from "@/_shared/validations";
import { tenantId } from "@/_shared/base-models";

export interface CreateRoleDto {
  tenantId: tenantId & IsUUID;
  name: string;
  permissionIds: (string & IsUUID)[];
}
