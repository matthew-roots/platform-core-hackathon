import { IsUUID } from "@/_shared/validations";
import { MaxLen, MinLen } from "encore.dev/validate";

export interface CreateProjectDto {
  name: string & (MinLen<1> & MaxLen<100>);
  tenantId: string & IsUUID;
}
