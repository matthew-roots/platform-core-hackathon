import { IsUUID } from "@/types/validations";

export interface EnvironmentResponseDto {
  environmentId: string & IsUUID;
  name: string;
  description?: string;
  createdBy: string & IsUUID;
  createdAt: string;
}
