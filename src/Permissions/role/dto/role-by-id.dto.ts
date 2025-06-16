import { IsUUID } from "@/_shared/validations";

export interface RoleByIdDto {
  id: string & IsUUID;
}
