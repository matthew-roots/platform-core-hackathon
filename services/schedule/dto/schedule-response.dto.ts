import { ScheduleConfiguration } from "./create-schedule.dto";

export interface ScheduleResponseDto {
  id: string;
  organizationId: string;
  flowId?: string;
  isActive: boolean;
  temporalName?: string;
  configuration: ScheduleConfiguration;
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date;
  updatedBy?: string;
  temporal?: TemporalScheduleDetails;
}

export interface TemporalScheduleDetails {
  scheduleId: string;
  state: {
    paused: boolean;
    note?: string;
    remainingActions?: number;
  };
  runtimeSpec: any;
  runtimePolicies: any;
  workflowDetails: {
    workflowId: string;
    workflowType: string;
    taskQueue: string;
  };
  info: {
    nextActionTimes: string[]; // ISO date strings for next scheduled runs
    recentActions: Array<{
      scheduledAt: string;
      takenAt: string;
      action: {
        type: string;
        workflowId?: string;
        runId?: string;
      };
    }>;
    numActionsTaken: number;
    numActionsMissedCatchupWindow: number;
    numActionsSkippedOverlap: number;
    createdAt: string;
    lastUpdatedAt?: string;
  };
}
