import { IsUUID } from "@/types/validations";

export interface CreateEnvironmentRequestDto {
  name: string;
  description?: string;
  environmentId?: string;
  createdBy: string & IsUUID;
}
