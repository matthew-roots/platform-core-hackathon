import type { Role } from "@/services/permissions/backend/models/role.models";
import { PermissionResponseDto } from "@/services/permissions/backend/dto/permission-response.dto";
import { OmitMetadata, tenantId } from "@/types/base-models";

export interface RoleResponseDto {
  id: Role["id"];
  name: Role["name"];
  tenantId?: string | undefined | null;
  permissions?: OmitMetadata<PermissionResponseDto>[];
  createdAt: Date;
  updatedAt?: Date | undefined | null;
}
