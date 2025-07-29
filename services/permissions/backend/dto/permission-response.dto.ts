import { tenantId } from "@/types/base-models";
import type { Permission } from "@/services/permissions/backend/models/role.models";

export interface PermissionResponseDto {
  id: Permission["id"];
  scope: Permission["scope"];
  action: Permission["action"];
  key: Permission["key"];
  createdAt: Permission["createdAt"];
  createdBy: Permission["createdBy"];
  tenantId?: tenantId;
}
