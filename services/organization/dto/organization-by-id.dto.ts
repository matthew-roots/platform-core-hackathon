import { IsUUID } from "@/types/validations";

export interface OrganizationByIdDto {
  id: string & IsUUID;
}
