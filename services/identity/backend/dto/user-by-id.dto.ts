import { IsUUID } from "@/types/validations";

export interface UserByIdDto {
  id: string & IsUUID;
}
