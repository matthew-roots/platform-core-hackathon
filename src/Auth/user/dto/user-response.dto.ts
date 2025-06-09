import { OmitMetadata } from "@/_shared/base-models";
import { PermissionResponseDto } from "@/Auth/permission/dto/permission-response.dto";
import { RoleResponseDto } from "@/Auth/role/dto/role-response.dto";
import type { User, UserStatus } from "@/Auth/models";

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
