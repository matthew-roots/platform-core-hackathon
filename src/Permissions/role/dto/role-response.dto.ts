import type { Role } from "@/Permissions/models";
import { PermissionResponseDto } from "@/Permissions/permission/dto/permission-response.dto";
import { OmitMetadata, tenantId } from "@/_shared/base-models";

export interface RoleResponseDto {
  id: Role["id"];
  name: Role["name"];
  tenantId?: string | undefined | null;
  permissions?: OmitMetadata<PermissionResponseDto>[];
  createdAt: Date;
  updatedAt?: Date | undefined | null;
}
