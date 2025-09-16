import { IsUUID } from "@/types/validations";

// Overlap policy options for schedule execution (matches Temporal ScheduleOverlapPolicy)
export type OverlapPolicy =
  | "SKIP"
  | "BUFFER_ONE"
  | "BUFFER_ALL"
  | "CANCEL_OTHER"
  | "TERMINATE_OTHER"
  | "ALLOW_ALL";

export interface CreateScheduleDto {
  flowId?: string & IsUUID;
  isActive?: boolean;
  configuration: ScheduleConfiguration;
}

export interface ScheduleConfiguration {
  spec: ScheduleSpec;
  action?: ScheduleAction;
  policies?: SchedulePolicies;
  state?: ScheduleState;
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
    dayOfWeek?: string[]; // "SUNDAY", "MONDAY", "TUESDAY", etc.
    dayOfMonth?: number[];
    month?: string[]; // "JANUARY", "FEBRUARY", "MARCH", etc.
    year?: number[];
    comment?: string;
  }>;
  skip?: Array<{
    hour?: number[];
    minute?: number[];
    second?: number[];
    dayOfWeek?: string[]; // "SUNDAY", "MONDAY", "TUESDAY", etc.
    dayOfMonth?: number[];
    month?: string[]; // "JANUARY", "FEBRUARY", "MARCH", etc.
    year?: number[];
    comment?: string;
  }>;
  startAt?: string;
  endAt?: string;
  jitter?: string;
  timezone?: string;
}

export interface ScheduleAction {
  args?: any[];
  workflowType?: string;
  taskQueue?: string;
}

export interface SchedulePolicies {
  overlap?: OverlapPolicy;
  catchupWindow?: string;
  pauseOnFailure?: boolean;
}

export interface ScheduleState {
  /**
   * Start the schedule in paused state
   * @default false
   */
  paused?: boolean;

  /**
   * Informative note about the schedule state
   */
  note?: string;

  /**
   * Limit the total number of executions for this schedule.
   * The schedule will stop executing when this number reaches 0.
   * If undefined, the schedule will run indefinitely.
   * @example 5 // Schedule will execute exactly 5 times then stop
   * @example undefined // Schedule runs forever (default)
   */
  remainingActions?: number;

  /**
   * Trigger one execution immediately when the schedule is created
   * @default false
   */
  triggerImmediately?: boolean;
}
