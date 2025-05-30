import { IsURL, MinLen } from "encore.dev/validate";

export interface CreateIdentityProviderDto {
  name: string & MinLen<1>;
  domainHint: string & MinLen<1>;
  hostnames: (string & IsURL)[];
}
