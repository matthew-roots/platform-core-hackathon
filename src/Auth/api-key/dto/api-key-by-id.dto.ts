import { IsUUID } from "@/_shared/validations";

export interface ApiKeyByIdDto {
  id: string & IsUUID;
}
