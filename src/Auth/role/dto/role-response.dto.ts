import type { Role, Permission } from "@/Auth/models";
import { PermissionResponseDto } from "@/Auth/permission/dto/permission-response.dto";
import { OmitMetadata, tenantId } from "@/_shared/base-models";

export interface RoleResponseDto {
  id: Role["id"];
  name: Role["name"];
  tenantId?: tenantId | null;
  permissions?: OmitMetadata<PermissionResponseDto>[];
  createdAt: Date;
  updatedAt?: Date | null;
}
