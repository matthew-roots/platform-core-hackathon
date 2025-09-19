import { IsUUID } from "@/types/validations";
import { CreateDtoWithOrganizationId } from "@/types/service-interfaces";

export interface CreateApiKeyDto extends CreateDtoWithOrganizationId {
  // organizationId is already defined in CreateDtoWithOrganizationId
  projectIds?: (string & IsUUID)[];
  permissions?: string[];
  expiresAt?: Date;
}
