import { IsUUID } from "@/types/validations";
import { MaxLen, MinLen } from "encore.dev/validate";

export interface CreateEnvironmentRequestDto {
  name: string & (MinLen<1> & MaxLen<100>);
  description?: string & MaxLen<500>;
  environmentId?: string & IsUUID;
}
