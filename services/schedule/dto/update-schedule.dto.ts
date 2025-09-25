import { IsUUID } from "@/types/validations";
import type { ScheduleOptions } from "../../temporal/dto/schedule-options.dto";

export interface UpdateScheduleDto {
  id: string & IsUUID;
  flowId?: string & IsUUID;
  isActive?: boolean;
  configuration?: ScheduleOptions;
}
