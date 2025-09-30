/**
 * Temporal Service Integration
 *
 * High-level service for integrating Temporal schedules with our database schedules
 */

import log from "encore.dev/log";
import type {
  ScheduleOptions,
  TemporalScheduleDetails,
} from "./schedule-operations";
import {
  createTemporalSchedule,
  updateTemporalSchedule,
  deleteTemporalSchedule,
  pauseTemporalSchedule,
  unpauseTemporalSchedule,
  triggerTemporalSchedule,
  getTemporalScheduleDetails,
} from "./schedule-operations";

export class TemporalScheduleService {
  /**
   * Generate a unique temporal schedule ID based on our database schedule UUID
   * Format: schedule-{organizationId}-{scheduleId}
   * This ensures uniqueness across organizations and prevents ID collisions
   */
  static generateTemporalScheduleId(
    organizationId: string,
    scheduleId: string,
  ): string {
    return `schedule-${organizationId}-${scheduleId}`;
  }

  /**
   * Create a schedule both in database and Temporal
   */
  static async createScheduleInTemporal(
    organizationId: string,
    scheduleId: string,
    configuration: ScheduleOptions,
  ): Promise<string> {
    const temporalScheduleId = this.generateTemporalScheduleId(
      organizationId,
      scheduleId,
    );

    try {
      await createTemporalSchedule(temporalScheduleId, configuration);

      log.info("Temporal schedule successfully created", {
        organizationId,
        scheduleId,
        temporalScheduleId,
      });

      // Return the temporal schedule ID so it can be stored in database
      return temporalScheduleId;
    } catch (error: any) {
      log.error("Failed to create Temporal schedule", {
        organizationId,
        scheduleId,
        temporalScheduleId,
        error: error.message,
      });

      // Re-throw to allow caller to handle
      throw error;
    }
  }

  /**
   * Update a schedule in Temporal
   */
  static async updateScheduleInTemporal(
    organizationId: string,
    scheduleId: string,
    configuration: ScheduleOptions,
  ): Promise<void> {
    const temporalScheduleId = this.generateTemporalScheduleId(
      organizationId,
      scheduleId,
    );

    try {
      await updateTemporalSchedule(temporalScheduleId, configuration);

      log.info("Temporal schedule successfully updated", {
        organizationId,
        scheduleId,
        temporalScheduleId,
      });
    } catch (error: any) {
      log.error("Failed to update Temporal schedule", {
        organizationId,
        scheduleId,
        temporalScheduleId,
        error: error.message,
      });

      throw error;
    }
  }

  /**
   * Delete a schedule from Temporal
   */
  static async deleteSchedule(
    organizationId: string,
    scheduleId: string,
  ): Promise<void> {
    const temporalScheduleId = this.generateTemporalScheduleId(
      organizationId,
      scheduleId,
    );

    try {
      await deleteTemporalSchedule(temporalScheduleId);

      log.info("Temporal schedule successfully deleted", {
        organizationId,
        scheduleId,
        temporalScheduleId,
      });
    } catch (error: any) {
      log.error("Failed to delete Temporal schedule", {
        organizationId,
        scheduleId,
        temporalScheduleId,
        error: error.message,
      });

      // Don't throw for deletes - we still want to delete from database
      // even if Temporal delete fails
    }
  }

  /**
   * Pause a schedule in Temporal
   */
  static async pauseSchedule(
    organizationId: string,
    scheduleId: string,
    note?: string,
  ): Promise<void> {
    const temporalScheduleId = this.generateTemporalScheduleId(
      organizationId,
      scheduleId,
    );

    try {
      await pauseTemporalSchedule(temporalScheduleId, note);

      log.info("Temporal schedule successfully paused", {
        organizationId,
        scheduleId,
        temporalScheduleId,
      });
    } catch (error: any) {
      log.error("Failed to pause Temporal schedule", {
        organizationId,
        scheduleId,
        temporalScheduleId,
        error: error.message,
      });

      throw error;
    }
  }

  /**
   * Unpause a schedule in Temporal
   */
  static async unpauseSchedule(
    organizationId: string,
    scheduleId: string,
    note?: string,
  ): Promise<void> {
    const temporalScheduleId = this.generateTemporalScheduleId(
      organizationId,
      scheduleId,
    );

    try {
      await unpauseTemporalSchedule(temporalScheduleId, note);

      log.info("Temporal schedule successfully unpaused", {
        organizationId,
        scheduleId,
        temporalScheduleId,
      });
    } catch (error: any) {
      log.error("Failed to unpause Temporal schedule", {
        organizationId,
        scheduleId,
        temporalScheduleId,
        error: error.message,
      });

      throw error;
    }
  }

  /**
   * Trigger a schedule immediately in Temporal
   */
  static async triggerSchedule(
    organizationId: string,
    scheduleId: string,
  ): Promise<void> {
    const temporalScheduleId = this.generateTemporalScheduleId(
      organizationId,
      scheduleId,
    );

    try {
      await triggerTemporalSchedule(temporalScheduleId);

      log.info("Temporal schedule successfully triggered", {
        organizationId,
        scheduleId,
        temporalScheduleId,
      });
    } catch (error: any) {
      log.error("Failed to trigger Temporal schedule", {
        organizationId,
        scheduleId,
        temporalScheduleId,
        error: error.message,
      });

      throw error;
    }
  }

  /**
   * Get schedule details from Temporal
   */
  static async getScheduleDetails(
    organizationId: string,
    scheduleId: string,
  ): Promise<TemporalScheduleDetails | null> {
    const temporalScheduleId = this.generateTemporalScheduleId(
      organizationId,
      scheduleId,
    );

    try {
      const details = await getTemporalScheduleDetails(temporalScheduleId);

      if (details) {
        log.info("Temporal schedule details retrieved", {
          organizationId,
          scheduleId,
          temporalScheduleId,
        });
      }

      return details;
    } catch (error: any) {
      log.error("Failed to get Temporal schedule details", {
        organizationId,
        scheduleId,
        temporalScheduleId,
        error: error.message,
      });

      return null;
    }
  }

  /**
   * Check if a Temporal schedule exists and is reachable
   */
  static async scheduleExists(
    organizationId: string,
    scheduleId: string,
  ): Promise<boolean> {
    const details = await this.getScheduleDetails(organizationId, scheduleId);
    return details !== null;
  }

  /**
   * Sync schedule state between database and Temporal
   * This method will attempt to reconcile differences by:
   * - Creating missing Temporal schedules if they exist in DB and configuration is provided
   * - Syncing pause/unpause states between DB and Temporal
   */
  static async syncScheduleState(
    organizationId: string,
    scheduleId: string,
    dbIsActive: boolean,
    configuration?: ScheduleOptions,
  ): Promise<{
    dbState: boolean;
    temporalState: boolean | null;
    inSync: boolean;
    actions: string[];
  }> {
    const actions: string[] = [];

    try {
      let temporalDetails = await this.getScheduleDetails(
        organizationId,
        scheduleId,
      );
      let temporalIsActive = temporalDetails
        ? !temporalDetails.state.paused
        : null;

      // If schedule doesn't exist in Temporal but exists in DB with configuration, create it
      if (!temporalDetails && configuration) {
        try {
          log.info("Creating missing Temporal schedule", {
            organizationId,
            scheduleId,
          });

          await this.createScheduleInTemporal(organizationId, scheduleId, configuration);
          actions.push("created_temporal_schedule");

          // Re-fetch details after creation
          temporalDetails = await this.getScheduleDetails(
            organizationId,
            scheduleId,
          );
          temporalIsActive = temporalDetails
            ? !temporalDetails.state.paused
            : null;
        } catch (error) {
          log.error("Failed to create missing Temporal schedule", {
            organizationId,
            scheduleId,
            error: (error as Error).message,
          });
          actions.push("failed_to_create_temporal_schedule");
        }
      }

      // Now sync the active/pause states if both exist
      if (temporalDetails && temporalIsActive !== null) {
        if (dbIsActive && temporalDetails.state.paused) {
          try {
            await this.unpauseSchedule(organizationId, scheduleId);
            temporalIsActive = true;
            actions.push("unpaused_temporal_schedule");
          } catch (error) {
            log.error("Failed to unpause Temporal schedule", {
              organizationId,
              scheduleId,
              error: (error as Error).message,
            });
            actions.push("failed_to_unpause_temporal_schedule");
          }
        } else if (!dbIsActive && !temporalDetails.state.paused) {
          try {
            await this.pauseSchedule(organizationId, scheduleId);
            temporalIsActive = false;
            actions.push("paused_temporal_schedule");
          } catch (error) {
            log.error("Failed to pause Temporal schedule", {
              organizationId,
              scheduleId,
              error: (error as Error).message,
            });
            actions.push("failed_to_pause_temporal_schedule");
          }
        }
      }

      const inSync =
        temporalIsActive === null || temporalIsActive === dbIsActive;

      return {
        dbState: dbIsActive,
        temporalState: temporalIsActive,
        inSync,
        actions,
      };
    } catch (error: any) {
      log.error("Failed to sync schedule state", {
        organizationId,
        scheduleId,
        error: error.message,
      });

      return {
        dbState: dbIsActive,
        temporalState: null,
        inSync: false,
        actions: ["sync_failed"],
      };
    }
  }
}

// Export types for other services to use
export type { ScheduleOptions, TemporalScheduleDetails };
