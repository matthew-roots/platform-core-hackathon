import { IsUUID } from "@roots-ai/platform-types/validations";

export interface ProjectByIdDto {
  id: string & IsUUID;
}
