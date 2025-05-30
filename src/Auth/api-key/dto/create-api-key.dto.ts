import { IsUUID } from "@/_shared/validations";

export interface CreateApiKeyDto {
  tenantId: string & IsUUID;
  projectIds?: (string & IsUUID)[];
  permissions?: string[];
  expiresAt?: Date;
}
