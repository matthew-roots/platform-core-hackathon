import { BaseModel, organizationId } from "./base-models";
import type { Permission } from "./permission";
import type { Project } from "./project";
import type { Role } from "./role";

export interface ApiKey extends BaseModel {
  apiKeyPrefix: string;
  apiKeyHash: string;
  organizationId: organizationId;
  projectIds: Project["id"][];
  permissions?: Partial<Permission>[];
  roles?: Partial<Role>[];
  expiresAt: Date | null;
  isExpired?: boolean;
}
