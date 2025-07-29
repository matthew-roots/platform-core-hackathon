import { OmitMetadata } from "@/types/base-models";
import { PermissionResponseDto } from "@/services/permissions/backend/dto/permission-response.dto";
import { RoleResponseDto } from "@/services/permissions/backend/dto/role-response.dto";
import { ApiKeyResponseDto } from "@/services/identity/backend/dto/api-key-response.dto";

export interface ApiKeyWithPermissionsResponseDto extends ApiKeyResponseDto {
  roles: OmitMetadata<RoleResponseDto>[];
  permissions: OmitMetadata<PermissionResponseDto>[];
}
