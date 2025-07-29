import { IsUUID } from "@/types/validations";

export interface PermissionByIdDto {
  id: string & IsUUID;
}
