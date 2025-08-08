import { OmitMetadata } from "@roots-ai/platform-types/base-models";
import { PermissionResponseDto } from "@/permission/dto/permission-response.dto";
import { RoleResponseDto } from "@/role/dto/role-response.dto";
import { ApiKeyResponseDto } from "@/api-key/dto/api-key-response.dto";

export interface ApiKeyWithPermissionsResponseDto extends ApiKeyResponseDto {
  roles: OmitMetadata<RoleResponseDto>[];
  permissions: OmitMetadata<PermissionResponseDto>[];
}
