import { IsUUID } from "@roots-ai/platform-types/validations";

export interface RoleByIdDto {
  id: string & IsUUID;
}
