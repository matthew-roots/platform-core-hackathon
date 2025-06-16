import { IsUUID } from "@/_shared/validations";
import { CreateDtoWithTenantId } from "@/_shared/service-interfaces";

export interface CreateApiKeyDto extends CreateDtoWithTenantId {
  // tenantId is already defined in CreateDtoWithTenantId
  projectIds?: (string & IsUUID)[];
  permissions?: string[];
  expiresAt?: Date;
}
