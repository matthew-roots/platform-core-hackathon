import { OmitMetadata } from "@/_shared/base-models";
import { PermissionResponseDto } from "@/Permissions/permission/dto/permission-response.dto";
import { RoleResponseDto } from "@/Permissions/role/dto/role-response.dto";
import type { User, UserStatus } from "@/Identity/models";

export interface UserResponseDto {
  id: User["id"];
  firstName: User["firstName"] | null;
  lastName: User["lastName"] | null;
  email: User["email"];
  roles?: OmitMetadata<RoleResponseDto>[];
  permissions?: OmitMetadata<PermissionResponseDto>[];
  status: UserStatus;
  activatedAt?: Date | null;
  createdAt: Date;
  updatedAt?: Date | null;
}
