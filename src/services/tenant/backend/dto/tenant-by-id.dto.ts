import { IsUUID } from "@/types/validations";

export interface TenantByIdDto {
  id: string & IsUUID;
}
