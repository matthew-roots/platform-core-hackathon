import { IsURL, MinLen } from "encore.dev/validate";
import { CreateDtoWithOrganizationId } from "@/types/service-interfaces";

export interface CreateIdentityProviderDto extends CreateDtoWithOrganizationId {
  // organizationId is already defined in CreateDtoWithOrganizationId
  name: string & MinLen<1>;
  domainHint: string & MinLen<1>;
  hostnames: (string & IsURL)[];
}
