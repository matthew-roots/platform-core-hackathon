import { IsUUID } from "@/types/validations";
import { tenantId } from "@/types/base-models";

export interface CreateRoleDto {
  tenantId: tenantId & IsUUID;
  name: string;
  permissionIds: (string & IsUUID)[];
}
