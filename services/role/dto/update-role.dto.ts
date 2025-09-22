import { IsUUID } from "@/types/validations";
import { organizationId } from "@roots-ai/platform-types/base-models";

export interface UpdateRoleDto {
  id: string & IsUUID;
  name: string;
  organizationId: organizationId & IsUUID;
  permissionIds: (string & IsUUID)[];
}
