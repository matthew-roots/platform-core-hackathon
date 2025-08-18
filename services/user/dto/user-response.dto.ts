import { OmitMetadata } from "@roots-ai/platform-types/base-models";
import { PermissionResponseDto } from "@/permission/dto/permission-response.dto";
import { RoleResponseDto } from "@/role/dto/role-response.dto";
import type { User, UserStatus } from "@roots-ai/platform-types/user";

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
