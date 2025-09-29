/**
 * Schedule Configuration DTOs
 * Used for creating and updating schedules in Temporal
 */

// Overlap policy options for schedule execution (matches Temporal ScheduleOverlapPolicy)
export type OverlapPolicy =
  | "SKIP"
  | "BUFFER_ONE"
  | "BUFFER_ALL"
  | "CANCEL_OTHER"
  | "TERMINATE_OTHER"
  | "ALLOW_ALL";

export interface ScheduleCalendar {
  hour?: number[];
  minute?: number[];
  second?: number[];
  dayOfWeek?: string[]; // "SUNDAY", "MONDAY", "TUESDAY", etc.
  dayOfMonth?: number[];
  month?: string[]; // "JANUARY", "FEBRUARY", "MARCH", etc.
  year?: number[];
  comment?: string;
}

export interface ScheduleInterval {
  every: string;
  offset?: string;
}

export interface ScheduleSpec {
  cronExpressions?: string[];
  intervals?: ScheduleInterval[];
  calendars?: ScheduleCalendar[];
  skip?: ScheduleCalendar[]; // Skip calendars (exclusions)
  startAt?: string; // ISO date string
  endAt?: string;   // ISO date string
  jitter?: string;  // Duration string
  timezone?: string;
}

export interface ScheduleAction {
  workflowType?: string;
  taskQueue?: string;
  args?: unknown[]; // External workflow arguments - should be unknown
}

export interface SchedulePolicies {
  overlap?: OverlapPolicy;
  catchupWindow?: string; // Duration string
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

export interface ScheduleOptions {
  spec: ScheduleSpec;
  action?: ScheduleAction;
  policies?: SchedulePolicies;
  state?: ScheduleState;
  memo?: Record<string, unknown>; // External memo data should be unknown
  searchAttributes?: Record<string, string | number | boolean>;
}
