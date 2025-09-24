import type { BaseModel } from "./base-models";
import type { organizationId } from "./base-models";
import type { Permission } from "./permission";

export interface Role extends BaseModel {
  organizationId?: organizationId | null;
  name: string;
  permissions: Permission[];
}
