import { Tenant } from "@/Tenant/models";
import { MaxLen, MinLen } from "encore.dev/validate";

export interface CreateTenantDto {
  name: string & (MinLen<1> & MaxLen<100>);
  decisionTreeId?: number | null;
}
