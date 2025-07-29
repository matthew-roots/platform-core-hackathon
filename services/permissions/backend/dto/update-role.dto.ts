import { IsUUID } from "@/types/validations";
import { tenantId } from "@/types/base-models";

export interface UpdateRoleDto {
  id: string & IsUUID;
  name: string;
  tenantId: tenantId & IsUUID;
  permissionIds: (string & IsUUID)[];
}
