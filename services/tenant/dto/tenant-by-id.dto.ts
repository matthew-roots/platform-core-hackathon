import { IsUUID } from "@roots-ai/platform-types/validations";

export interface TenantByIdDto {
  id: string & IsUUID;
}
