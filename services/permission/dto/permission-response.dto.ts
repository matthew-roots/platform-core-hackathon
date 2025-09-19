import type { organizationId } from "@roots-ai/platform-types/base-models";
import type { Permission } from "@roots-ai/platform-types/permission";

export interface PermissionResponseDto {
  id: Permission["id"];
  scope: Permission["scope"];
  action: Permission["action"];
  key: Permission["key"];
  createdAt: Permission["createdAt"];
  createdBy: Permission["createdBy"];
  organizationId?: organizationId;
}
