/**
 * Temporal Schedule Operations
 *
 * Functions for managing schedules in Temporal
 */

import { getTemporalClient } from "./client";
import { ScheduleOverlapPolicy } from "@temporalio/client";
import log from "encore.dev/log";
import { secret } from "encore.dev/config";
import { ScheduleConfiguration } from "../dto/create-schedule.dto";

// Configuration from secrets
const DSLWorkflowType = secret("DSLWorkflowType");
const DSLTaskQueue = secret("DSLTaskQueue");

export interface TemporalScheduleDetails {
  scheduleId: string;
  spec: {
    intervals?: Array<{
      every?: string;
      offset?: string;
    }>;
    calendars?: Array<{
      hour?: number[];
      dayOfWeek?: string[]; // "MONDAY", "TUESDAY", etc.
      dayOfMonth?: number[];
      month?: number[];
      year?: number[];
      comment?: string;
    }>;
    cronExpressions?: string[];
    startAt?: string;
    endAt?: string;
    jitter?: string;
    timezone?: string;
  };
  action: {
    workflowType: string;
    workflowId?: string;
    taskQueue: string;
    args?: any[];
    memo?: Record<string, any>;
    searchAttributes?: Record<string, any>;
  };
  policies: {
    overlapPolicy: string;
    catchupWindow?: string;
    pauseOnFailure?: boolean;
  };
  state: {
    paused: boolean;
    note?: string;
    remainingActions?: number;
  };
  info: {
    nextActionTimes: string[]; // ISO date strings for next 5 scheduled runs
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

/**
 * Convert string overlap policy to Temporal enum
 */
export function convertOverlapPolicy(policy?: string): ScheduleOverlapPolicy {
  if (!policy) return ScheduleOverlapPolicy.SKIP;

  // Direct mapping to Temporal enum
  if (policy in ScheduleOverlapPolicy) {
    return ScheduleOverlapPolicy[policy as keyof typeof ScheduleOverlapPolicy];
  }

  // Default fallback
  return ScheduleOverlapPolicy.SKIP;
}

/**
 * Create a schedule in Temporal
 */
export async function createTemporalSchedule(
  scheduleId: string,
  configuration: ScheduleConfiguration,
): Promise<void> {
  try {
    const client = await getTemporalClient();

    // Build the schedule spec - using any for Temporal's complex type requirements
    const spec: any = {};

    if (configuration.spec.cronExpressions?.length) {
      spec.cronExpressions = configuration.spec.cronExpressions;
    }

    if (configuration.spec.intervals?.length) {
      spec.intervals = configuration.spec.intervals;
    }

    if (configuration.spec.calendars?.length) {
      spec.calendars = configuration.spec.calendars;
    }

    if (configuration.spec.startAt) {
      spec.startAt = new Date(configuration.spec.startAt);
    }

    if (configuration.spec.endAt) {
      spec.endAt = new Date(configuration.spec.endAt);
    }

    if (configuration.spec.jitter) {
      spec.jitter = configuration.spec.jitter;
    }

    if (configuration.spec.timezone) {
      spec.timezone = configuration.spec.timezone;
    }

    if (configuration.spec.skip?.length) {
      // Use skip calendars directly - no transformation needed
      spec.skip = configuration.spec.skip;
    }

    // Build the action - using any due to Temporal's complex type requirements
    const action: any = {
      type: "startWorkflow", // Required by Temporal
      workflowType: configuration.action?.workflowType || DSLWorkflowType(),
      taskQueue: configuration.action?.taskQueue || DSLTaskQueue(),
      args: configuration.action?.args || [
        {
          variables: {},
          workflow: {
            do: [
              {
                wait: {
                  wait: {
                    seconds: 1,
                  },
                },
              },
            ],
            document: {
              dsl: "1.0.0",
              name: "default-schedule-workflow",
              namespace: "default",
              version: "1.0.0",
            },
          },
        },
      ],
    };

    if (configuration.memo) {
      action.memo = configuration.memo;
    }

    if (configuration.searchAttributes) {
      action.searchAttributes = configuration.searchAttributes;
    }

    // Build the policies - using any due to Temporal's Duration type complexity
    const policies: any = {
      overlap: convertOverlapPolicy(configuration.policies?.overlap),
      pauseOnFailure: configuration.policies?.pauseOnFailure || false,
    };

    if (configuration.policies?.catchupWindow) {
      policies.catchupWindow = configuration.policies.catchupWindow;
    }

    // Build the state - includes remainingActions and other state settings
    const state: any = {};

    if (configuration.state?.paused !== undefined) {
      state.paused = configuration.state.paused;
    }

    if (configuration.state?.note) {
      state.note = configuration.state.note;
    }

    if (configuration.state?.remainingActions !== undefined) {
      state.remainingActions = configuration.state.remainingActions;
    }

    if (configuration.state?.triggerImmediately !== undefined) {
      state.triggerImmediately = configuration.state.triggerImmediately;
    }

    // Create the schedule
    await client.schedule.create({
      scheduleId,
      spec,
      action,
      policies,
      ...(Object.keys(state).length > 0 && { state }),
    });

    log.info("Temporal schedule created", { scheduleId });
  } catch (error: any) {
    log.error("Failed to create Temporal schedule", {
      scheduleId,
      error: error.message,
    });
    throw new Error(`Failed to create Temporal schedule: ${error.message}`);
  }
}

/**
 * Update a schedule in Temporal
 */
export async function updateTemporalSchedule(
  scheduleId: string,
  configuration: ScheduleConfiguration,
): Promise<void> {
  try {
    const client = await getTemporalClient();
    const scheduleHandle = client.schedule.getHandle(scheduleId);

    // Build the update spec - using any due to Temporal's complex type requirements for ScheduleSpec
    const spec: any = {};

    if (configuration.spec.cronExpressions?.length) {
      spec.cronExpressions = configuration.spec.cronExpressions;
    }

    if (configuration.spec.intervals?.length) {
      spec.intervals = configuration.spec.intervals;
    }

    if (configuration.spec.calendars?.length) {
      spec.calendars = configuration.spec.calendars;
    }

    if (configuration.spec.startAt) {
      spec.startAt = new Date(configuration.spec.startAt);
    }

    if (configuration.spec.endAt) {
      spec.endAt = new Date(configuration.spec.endAt);
    }

    if (configuration.spec.jitter) {
      spec.jitter = configuration.spec.jitter;
    }

    if (configuration.spec.timezone) {
      spec.timezone = configuration.spec.timezone;
    }

    if (configuration.spec.skip?.length) {
      // Use skip calendars directly - no transformation needed
      spec.skip = configuration.spec.skip;
    }

    const action: any = {
      workflowType: configuration.action?.workflowType || DSLWorkflowType(),
      taskQueue: configuration.action?.taskQueue || DSLTaskQueue(),
      args: configuration.action?.args || [
        {
          variables: {},
          workflow: {
            do: [
              {
                wait: {
                  wait: {
                    seconds: 1,
                  },
                },
              },
            ],
            document: {
              dsl: "1.0.0",
              name: "default-schedule-workflow",
              namespace: "default",
              version: "1.0.0",
            },
          },
        },
      ],
    };

    if (configuration.memo) {
      action.memo = configuration.memo;
    }

    if (configuration.searchAttributes) {
      action.searchAttributes = configuration.searchAttributes;
    }

    const policies: any = {
      overlap: convertOverlapPolicy(configuration.policies?.overlap),
      pauseOnFailure: configuration.policies?.pauseOnFailure || false,
    };

    if (configuration.policies?.catchupWindow) {
      policies.catchupWindow = configuration.policies.catchupWindow;
    }

    await scheduleHandle.update((prevSchedule) => ({
      ...prevSchedule,
      spec,
      action,
      policies,
    }));

    log.info("Temporal schedule updated", { scheduleId });
  } catch (error: any) {
    log.error("Failed to update Temporal schedule", {
      scheduleId,
      error: error.message,
    });
    throw new Error(`Failed to update Temporal schedule: ${error.message}`);
  }
}

/**
 * Delete a schedule in Temporal
 */
export async function deleteTemporalSchedule(
  scheduleId: string,
): Promise<void> {
  try {
    const client = await getTemporalClient();
    const scheduleHandle = client.schedule.getHandle(scheduleId);

    await scheduleHandle.delete();

    log.info("Temporal schedule deleted", { scheduleId });
  } catch (error: any) {
    log.error("Failed to delete Temporal schedule", {
      scheduleId,
      error: error.message,
    });
    throw new Error(`Failed to delete Temporal schedule: ${error.message}`);
  }
}

/**
 * Pause a schedule in Temporal
 */
export async function pauseTemporalSchedule(
  scheduleId: string,
  note?: string,
): Promise<void> {
  try {
    const client = await getTemporalClient();
    const scheduleHandle = client.schedule.getHandle(scheduleId);

    await scheduleHandle.pause(note);

    log.info("Temporal schedule paused", { scheduleId, note });
  } catch (error: any) {
    log.error("Failed to pause Temporal schedule", {
      scheduleId,
      error: error.message,
    });
    throw new Error(`Failed to pause Temporal schedule: ${error.message}`);
  }
}

/**
 * Unpause a schedule in Temporal
 */
export async function unpauseTemporalSchedule(
  scheduleId: string,
  note?: string,
): Promise<void> {
  try {
    const client = await getTemporalClient();
    const scheduleHandle = client.schedule.getHandle(scheduleId);

    await scheduleHandle.unpause(note);

    log.info("Temporal schedule unpaused", { scheduleId, note });
  } catch (error: any) {
    log.error("Failed to unpause Temporal schedule", {
      scheduleId,
      error: error.message,
    });
    throw new Error(`Failed to unpause Temporal schedule: ${error.message}`);
  }
}

/**
 * Trigger a schedule immediately in Temporal
 */
export async function triggerTemporalSchedule(
  scheduleId: string,
  overlapPolicy?: ScheduleOverlapPolicy,
): Promise<void> {
  try {
    const client = await getTemporalClient();
    const scheduleHandle = client.schedule.getHandle(scheduleId);

    await scheduleHandle.trigger(overlapPolicy);

    log.info("Temporal schedule triggered", { scheduleId });
  } catch (error: any) {
    log.error("Failed to trigger Temporal schedule", {
      scheduleId,
      error: error.message,
    });
    throw new Error(`Failed to trigger Temporal schedule: ${error.message}`);
  }
}

/**
 * Get schedule details from Temporal
 */
export async function getTemporalScheduleDetails(
  scheduleId: string,
): Promise<TemporalScheduleDetails | null> {
  try {
    const client = await getTemporalClient();
    const scheduleHandle = client.schedule.getHandle(scheduleId);

    const description = await scheduleHandle.describe();

    return {
      scheduleId,
      spec: {
        // Using any for Temporal's complex internal types that aren't fully exported
        intervals: description.spec.intervals?.map((interval: any) => ({
          every: interval.every,
          offset: interval.offset,
        })),
        calendars: description.spec.calendars?.map((cal: any) => ({
          hour: cal.hour,
          dayOfWeek: cal.dayOfWeek,
          dayOfMonth: cal.dayOfMonth,
          month: cal.month,
          year: cal.year,
          comment: cal.comment,
        })),
        // Temporal's ScheduleSpec type doesn't expose cronExpressions in TypeScript
        cronExpressions: (description.spec as any).cronExpressions || [],
        startAt: description.spec.startAt?.toISOString(),
        endAt: description.spec.endAt?.toISOString(),
        jitter: description.spec.jitter?.toString(),
        timezone: description.spec.timezone || "UTC",
      },
      action: {
        // Temporal's action type is complex and not fully exported
        workflowType: (description.action as any)?.workflowType || "unknown",
        workflowId: (description.action as any)?.workflowId,
        taskQueue: (description.action as any)?.taskQueue || "unknown",
        args: (description.action as any)?.args,
        memo: (description.action as any)?.memo,
        searchAttributes: (description.action as any)?.searchAttributes,
      },
      policies: {
        overlapPolicy: description.policies.overlap?.toString() || "SKIP",
        catchupWindow: description.policies.catchupWindow?.toString(),
        pauseOnFailure: description.policies.pauseOnFailure || false,
      },
      state: {
        paused: description.state.paused || false,
        note: description.state.note,
        remainingActions: description.state.remainingActions
          ? Number(description.state.remainingActions)
          : undefined,
      },
      info: {
        nextActionTimes: (description.info?.nextActionTimes || []).map(
          (date: Date) => date.toISOString(),
        ),
        recentActions: (description.info?.recentActions || []).map(
          (action: any) => ({
            scheduledAt: action.scheduledAt?.toISOString(),
            takenAt: action.takenAt?.toISOString(),
            action: {
              type: action.action?.type || "unknown",
              workflowId: action.action?.workflowId,
              runId: action.action?.runId,
            },
          }),
        ),
        numActionsTaken: description.info?.numActionsTaken || 0,
        numActionsMissedCatchupWindow:
          description.info?.numActionsMissedCatchupWindow || 0,
        numActionsSkippedOverlap:
          description.info?.numActionsSkippedOverlap || 0,
        createdAt:
          description.info?.createdAt?.toISOString() ||
          new Date().toISOString(),
        lastUpdatedAt: description.info?.lastUpdatedAt?.toISOString(),
      },
    };
  } catch (error: any) {
    log.error("Failed to get Temporal schedule details", {
      scheduleId,
      error: error.message,
    });
    return null;
  }
}
