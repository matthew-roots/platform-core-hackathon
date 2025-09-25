import { IsUUID } from "@/types/validations";
import type { ScheduleOptions } from "../../temporal/dto/schedule-options.dto";

export interface CreateScheduleDto {
  flowId: string & IsUUID;
  isActive?: boolean;
  temporalName?: string;
  configuration: ScheduleOptions;
}
