import { IsUUID } from "@/_shared/validations";

export interface UserByIdDto {
  id: string & IsUUID;
}
