import { IsUUID } from "@/_shared/validations";
import { tenantId } from "@/_shared/base-models";

export interface UpdateRoleDto {
  id: string & IsUUID;
  name: string;
  tenantId: tenantId & IsUUID;
  permissionIds: (string & IsUUID)[];
}
