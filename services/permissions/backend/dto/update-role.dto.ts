import { IsUUID } from "@roots-ai/platform-types/validations";
import { tenantId } from "@roots-ai/platform-types/base-models";

export interface UpdateRoleDto {
  id: string & IsUUID;
  name: string;
  tenantId: tenantId & IsUUID;
  permissionIds: (string & IsUUID)[];
}
