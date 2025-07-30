import { IsUUID } from "@roots-ai/platform-types/validations";

export interface PermissionByIdDto {
  id: string & IsUUID;
}
