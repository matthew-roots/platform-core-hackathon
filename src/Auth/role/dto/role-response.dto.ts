import type { Role, Permission } from "@/Auth/models";
import { tenantId } from "@/_shared/base-models";

export interface RoleResponseDto {
  id: Role["id"];
  name: Role["name"];
  tenantId: tenantId;
  permissions?: Permission[];
  createdAt: Date;
  updatedAt?: Date | null;
}
