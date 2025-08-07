import { OmitMetadata } from "@roots-ai/platform-types/base-models";
import { PermissionResponseDto } from "@/permissions/dto/permission-response.dto";
import { RoleResponseDto } from "@/permissions/dto/role-response.dto";
import { ApiKeyResponseDto } from "@/identity/dto/api-key-response.dto";

export interface ApiKeyWithPermissionsResponseDto extends ApiKeyResponseDto {
  roles: OmitMetadata<RoleResponseDto>[];
  permissions: OmitMetadata<PermissionResponseDto>[];
}
