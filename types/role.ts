import type { BaseModel } from "./base-models";
import type { tenantId } from "./base-models";
import type { Permission } from "./permission";

export interface Role extends BaseModel {
  tenantId?: tenantId | null;
  name: string;
  permissions: Permission[];
}
