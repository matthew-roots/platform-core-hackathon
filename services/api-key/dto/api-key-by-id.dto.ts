import { IsUUID } from "@roots-ai/platform-types/validations";

export interface ApiKeyByIdDto {
  id: string & IsUUID;
}
