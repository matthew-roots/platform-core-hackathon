import type { Role } from "@roots-ai/platform-types/role";
import { PermissionResponseDto } from "@/permissions/backend/dto/permission-response.dto";
import { OmitMetadata, tenantId } from "@roots-ai/platform-types/base-models";

export interface RoleResponseDto {
  id: Role["id"];
  name: Role["name"];
  tenantId?: string | undefined | null;
  permissions?: OmitMetadata<PermissionResponseDto>[];
  createdAt: Date;
  updatedAt?: Date | undefined | null;
}
