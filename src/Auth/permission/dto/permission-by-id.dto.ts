import { IsUUID } from "@/_shared/validations";

export interface PermissionByIdDto {
  id: string & IsUUID;
}
