import { OmitMetadata } from "@roots-ai/platform-types/base-models";
import { PermissionResponseDto } from "@/permissions/backend/dto/permission-response.dto";
import { RoleResponseDto } from "@/permissions/backend/dto/role-response.dto";
import type { User, UserStatus } from "@/identity/backend/models/models";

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
