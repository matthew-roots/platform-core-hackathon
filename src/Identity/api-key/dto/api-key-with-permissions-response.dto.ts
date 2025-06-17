import { OmitMetadata } from "@/_shared/base-models";
import { PermissionResponseDto } from "@/Permissions/permission/dto/permission-response.dto";
import { RoleResponseDto } from "@/Permissions/role/dto/role-response.dto";
import { ApiKeyResponseDto } from "@/Identity/api-key/dto/api-key-response.dto";

export interface ApiKeyWithPermissionsResponseDto extends ApiKeyResponseDto {
  roles: OmitMetadata<RoleResponseDto>[];
  permissions: OmitMetadata<PermissionResponseDto>[];
}
