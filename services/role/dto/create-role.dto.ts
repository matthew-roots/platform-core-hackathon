import { IsUUID } from "@roots-ai/platform-types/validations";
import { tenantId } from "@roots-ai/platform-types/base-models";

export interface CreateRoleDto {
  tenantId: tenantId & IsUUID;
  name: string;
  permissionIds: (string & IsUUID)[];
}
