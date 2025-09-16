import { MaxLen, MinLen } from "encore.dev/validate";
import { IsUUID } from "@/types/validations";
import { CreateDto } from "@/types/service-interfaces";

export interface CreateConfigurationDto extends CreateDto {
  projectId: string & IsUUID;
  name: string & (MinLen<1> & MaxLen<255>);
  environmentId: string & IsUUID;
  description?: string & MaxLen<1000>;
  value: Record<string, any>; // JSON object directly
}
