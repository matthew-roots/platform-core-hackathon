import { IsURL, MinLen } from "encore.dev/validate";
import { CreateDtoWithTenantId } from "@roots-ai/platform-types/service-interfaces";

export interface CreateIdentityProviderDto extends CreateDtoWithTenantId {
  // tenantId is already defined in CreateDtoWithTenantId
  name: string & MinLen<1>;
  domainHint: string & MinLen<1>;
  hostnames: (string & IsURL)[];
}
