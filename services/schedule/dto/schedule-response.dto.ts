import type { ScheduleOptions } from "../../temporal/dto/schedule-options.dto";
import type { TemporalScheduleDetails } from "../../temporal/dto/schedule-details.dto";

export interface ScheduleResponseDto {
  id: string;
  organizationId: string;
  flowId?: string;
  isActive: boolean;
  temporalName?: string;
  configuration: ScheduleOptions;
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date;
  updatedBy?: string;
  temporal?: TemporalScheduleDetails;
}
