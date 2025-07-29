import { IsUUID } from "@/types/validations";

export interface RoleByIdDto {
  id: string & IsUUID;
}
