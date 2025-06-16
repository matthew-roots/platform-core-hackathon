import type { Role, Permission } from "@/Identity/models";
import { PermissionResponseDto } from "@/Permissions/permission/dto/permission-response.dto";
import { OmitMetadata, tenantId } from "@/_shared/base-models";

export interface RoleResponseDto {
  id: Role["id"];
  name: Role["name"];
  tenantId?: tenantId | null;
  permissions?: OmitMetadata<PermissionResponseDto>[];
  createdAt: Date;
  updatedAt?: Date | null;
}
