import { MaxLen, MinLen } from "encore.dev/validate";
import { IsUUID } from "@/types/validations";

export interface CreateConfigurationDto {
  projectId: string & IsUUID;
  name: string & (MinLen<1> & MaxLen<255>);
  environment: string & (MinLen<1> & MaxLen<50>);
  description?: string & MaxLen<1000>;
  value: string; // JSON string that will be parsed and validated
}
