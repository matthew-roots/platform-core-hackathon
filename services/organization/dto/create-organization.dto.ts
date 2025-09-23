import { MaxLen, MinLen } from "encore.dev/validate";

export interface CreateOrganizationDto {
  name: string & (MinLen<1> & MaxLen<100>);
}
