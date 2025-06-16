import { IsUUID } from "@/_shared/validations";

export interface ProjectByIdDto {
  id: string & IsUUID;
}
