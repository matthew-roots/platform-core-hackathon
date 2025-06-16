import { MaxLen, MinLen } from "encore.dev/validate";

export interface CreateTenantDto {
  name: string & (MinLen<1> & MaxLen<100>);
}
