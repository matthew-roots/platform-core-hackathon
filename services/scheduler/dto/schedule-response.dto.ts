import { ScheduleConfiguration } from "./create-schedule.dto";

export interface ScheduleResponseDto {
  id: string;
  tenantId: string;
  flowId?: string;
  isActive: boolean;
  temporalName?: string;
  configuration: ScheduleConfiguration;
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date;
  updatedBy?: string;
}
