import { IsUUID } from "@/types/validations";

export interface ScheduleByIdDto {
  id: string & IsUUID;
}
