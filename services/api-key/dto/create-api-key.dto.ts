import { IsUUID } from "@roots-ai/platform-types/validations";
import { CreateDtoWithTenantId } from "@roots-ai/platform-types/service-interfaces";

export interface CreateApiKeyDto extends CreateDtoWithTenantId {
  // tenantId is already defined in CreateDtoWithTenantId
  projectIds?: (string & IsUUID)[];
  permissions?: string[];
  expiresAt?: Date;
}
