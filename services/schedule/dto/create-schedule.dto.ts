import { IsUUID } from "@roots-ai/platform-types/validations";

export interface CreateScheduleDto {
  flowId?: string & IsUUID;
  isActive?: boolean;
  configuration: ScheduleConfiguration;
}

export interface ScheduleConfiguration {
  spec: ScheduleSpec;
  action?: ScheduleAction;
  policies?: SchedulePolicies;
  memo?: Record<string, any>;
  searchAttributes?: Record<string, string | number | boolean>;
}

export interface ScheduleSpec {
  cronExpressions?: string[];
  intervals?: Array<{
    every: string;
    offset?: string;
  }>;
  calendars?: Array<{
    hour?: number[];
    minute?: number[];
    second?: number[];
    dayOfWeek?: string[]; // "MONDAY", "TUESDAY", etc.
    dayOfMonth?: number[];
    month?: number[];
    year?: number[];
    comment?: string;
  }>;
  startAt?: string;
  endAt?: string;
  jitter?: string;
  timeZone?: string;
}

export interface ScheduleAction {
  args?: any[];
  workflowType?: string;
  taskQueue?: string;
}

export interface SchedulePolicies {
  overlap?:
    | "skip"
    | "SKIP"
    | "buffer_one"
    | "BUFFER_ONE"
    | "buffer_all"
    | "BUFFER_ALL"
    | "cancel_other"
    | "CANCEL_OTHER"
    | "terminate_other"
    | "TERMINATE_OTHER"
    | "allow_all"
    | "ALLOW_ALL";
  catchupWindow?: string;
  pauseOnFailure?: boolean;
}
