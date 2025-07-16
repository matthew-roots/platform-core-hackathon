import { tenantId } from "@/_shared/base-models";
import type { Permission } from "@/Permissions/models";

export interface PermissionResponseDto {
  id: Permission["id"];
  scope: Permission["scope"];
  action: Permission["action"];
  key: Permission["key"];
  createdAt: Permission["createdAt"];
  createdBy: Permission["createdBy"];
  tenantId?: tenantId;
}
