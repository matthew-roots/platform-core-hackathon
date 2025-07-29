import { IsUUID } from "@/types/validations";

export interface ProjectByIdDto {
  id: string & IsUUID;
}
