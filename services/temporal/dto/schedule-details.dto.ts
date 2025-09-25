/**
 * Schedule Details Response DTO
 * Represents the full details of a schedule as returned from Temporal
 */

import type { ScheduleSpec, SchedulePolicies } from "./schedule-options.dto";

export interface TemporalScheduleDetails {
  scheduleId: string;
  state: {
    paused: boolean;
    note?: string;
    remainingActions?: number;
  };
  runtimeSpec: ScheduleSpec;
  runtimePolicies: SchedulePolicies;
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
