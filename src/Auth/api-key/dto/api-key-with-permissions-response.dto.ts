import { OmitMetadata } from "@/_shared/base-models";
import { PermissionResponseDto } from "@/Auth/permission/dto/permission-response.dto";
import { RoleResponseDto } from "@/Auth/role/dto/role-response.dto";
import { ApiKeyResponseDto } from "@/Auth/api-key/dto/api-key-response.dto";

export interface ApiKeyWithPermissionsResponseDto extends ApiKeyResponseDto {
  roles: OmitMetadata<RoleResponseDto>[];
  permissions: OmitMetadata<PermissionResponseDto>[];
}
