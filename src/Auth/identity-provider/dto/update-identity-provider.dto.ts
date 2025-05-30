import { IsURL, MinLen } from "encore.dev/validate";
import { IsUUID } from "@/_shared/validations";

export interface UpdateIdentityProviderDto {
  id: string & IsUUID;
  name?: string & MinLen<1>;
  domainHint?: string & MinLen<1>;
  hostnames?: (string & IsURL)[];
}
