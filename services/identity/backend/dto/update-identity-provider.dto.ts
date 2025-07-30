import { IsURL, MinLen } from "encore.dev/validate";
import { UpdateDto } from "@roots-ai/platform-types/service-interfaces";

export interface UpdateIdentityProviderDto extends UpdateDto {
  // id is already defined in UpdateDto
  name?: string & MinLen<1>;
  domainHint?: string & MinLen<1>;
  hostnames?: (string & IsURL)[];
}
