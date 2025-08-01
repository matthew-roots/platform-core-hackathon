import { IsUUID } from "@roots-ai/platform-types/validations";

export interface UserByIdDto {
  id: string & IsUUID;
}
