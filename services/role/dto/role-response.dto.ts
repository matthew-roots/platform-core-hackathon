import type { Role } from "@roots-ai/platform-types/role";
import { PermissionResponseDto } from "@/permission/dto/permission-response.dto";
import { OmitMetadata } from "@roots-ai/platform-types/base-models";

export interface RoleResponseDto {
  id: Role["id"];
  name: Role["name"];
  organizationId?: string | undefined | null;
  permissions?: OmitMetadata<PermissionResponseDto>[];
  createdAt: Date;
  updatedAt?: Date | undefined | null;
}
