import { IsUUID } from "@roots-ai/platform-types/validations";

export interface ScheduleByIdDto {
  id: string & IsUUID;
}
