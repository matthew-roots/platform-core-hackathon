import { IsURL, MinLen } from "encore.dev/validate";
import { IsUUID } from "@/_shared/validations";
import { CreateDtoWithTenantId } from "@/_shared/service-interfaces";

export interface CreateIdentityProviderDto extends CreateDtoWithTenantId {
  // tenantId is already defined in CreateDtoWithTenantId
  name: string & MinLen<1>;
  domainHint: string & MinLen<1>;
  hostnames: (string & IsURL)[];
}
