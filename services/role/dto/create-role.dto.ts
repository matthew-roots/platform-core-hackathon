import { IsUUID } from "@/types/validations";
import { organizationId } from "@roots-ai/platform-types/base-models";

export interface CreateRoleDto {
  organizationId: organizationId & IsUUID;
  name: string;
  permissionIds: (string & IsUUID)[];
}
