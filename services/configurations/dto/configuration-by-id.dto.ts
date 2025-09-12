import { IsUUID } from "@/types/validations";

export interface ConfigurationByIdDto {
  id: string & IsUUID;
}
