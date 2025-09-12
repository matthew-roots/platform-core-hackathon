import { IsUUID } from "@roots-ai/platform-types/validations";
import { ScheduleConfiguration } from "./create-schedule.dto";

export interface UpdateScheduleDto {
  id: string & IsUUID;
  flowId?: string & IsUUID;
  isActive?: boolean;
  configuration?: ScheduleConfiguration;
}
