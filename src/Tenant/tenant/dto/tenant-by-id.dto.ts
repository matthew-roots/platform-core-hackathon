import { IsUUID } from "@/_shared/validations";

export interface TenantByIdDto {
  id: string & IsUUID;
}
