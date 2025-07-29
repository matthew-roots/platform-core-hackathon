import { IsUUID } from "@/types/validations";

export interface ApiKeyByIdDto {
  id: string & IsUUID;
}
