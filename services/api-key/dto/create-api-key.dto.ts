import { IsUUID } from "@/types/validations";
import { CreateDtoWithTenantId } from "@/types/service-interfaces";

export interface CreateApiKeyDto extends CreateDtoWithTenantId {
  // tenantId is already defined in CreateDtoWithTenantId
  projectIds?: (string & IsUUID)[];
  permissions?: string[];
  expiresAt?: Date;
}
