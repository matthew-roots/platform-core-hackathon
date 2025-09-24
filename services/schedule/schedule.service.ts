import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { prisma } from "@/db/connection";
import type { ScheduleService } from "./schedule.interfaces";
import {
  CreateScheduleDto,
  ScheduleConfiguration,
} from "./dto/create-schedule.dto";
import { ListSchedulesDto } from "./dto/list-schedules.dto";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";
import { ScheduleResponseDto } from "./dto/schedule-response.dto";
import { TemporalScheduleService } from "../temporal/schedule-service";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import {
  ScheduleOrderByWithRelationInput,
  ScheduleUpdateInput,
  ScheduleWhereInput,
} from "@/db/client/models";

const notDeleted = {
  deletedAt: null,
};

export const scheduleService: ScheduleService<ScheduleResponseDto> = {
  findMany: async (
    organizationId,
    { page = 1, flowId, isActive }: ListSchedulesDto,
  ) => {
    const where: ScheduleWhereInput = {
      organizationId,
      ...notDeleted,
    };

    if (flowId) {
      where.flowId = flowId;
    }

    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    log.info("Schedule findMany query", {
      where,
      organizationId,
      page,
    });

    const [data, total] = await Promise.all([
      prisma.schedule.findMany({
        where,
        orderBy: {
          createdAt: "desc",
        } satisfies ScheduleOrderByWithRelationInput,
        ...getOffset(page),
      }),
      prisma.schedule.count({
        where,
      }),
    ]);

    log.info("Schedule findMany result", {
      dataCount: data.length,
      total,
      rawData: data.map((d) => ({
        id: d.id,
        organizationId: d.organizationId,
        flowId: d.flowId,
      })),
    });

    return {
      data: data.map(mapToResponseDto),
      total,
    };
  },

  findById: async (organizationId, id) => {
    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    return mapToResponseDto(schedule);
  },

  create: async (organizationId, data: CreateScheduleDto) => {
    const authData = getAuthDataOrThrow();

    // Note: Types will be updated after Prisma client regeneration
    const createData = {
      organizationId: organizationId, // Direct field assignment (no relation due to cross-schema limitation)
      flowId: data.flowId,
      // Default to inactive, require explicit activation
      isActive: data.isActive ?? false,
      configuration: data.configuration as any, // Prisma JSON type
      createdBy: authData.userID,
    };

    // Use transaction to ensure atomicity between database and Temporal operations
    return await prisma.$transaction(async (tx) => {
      // Create schedule in database first
      const schedule = await tx.schedule.create({
        data: createData,
      });

      // If schedule is active, create it in Temporal - REQUIRED
      if (schedule.isActive && data.configuration) {
        try {
          const temporalScheduleId =
            await TemporalScheduleService.createSchedule(
              organizationId,
              schedule.id,
              data.configuration,
            );

          // Update the database record with the generated temporal schedule ID
          const updatedSchedule = await tx.schedule.update({
            where: {
              scheduleId: {
                organizationId: organizationId,
                id: schedule.id,
              },
            },
            data: { temporalName: temporalScheduleId },
          });

          log.info("Schedule created in both database and Temporal", {
            scheduleId: schedule.id,
            organizationId,
            temporalScheduleId,
          });

          return mapToResponseDto(updatedSchedule);
        } catch (temporalError) {
          log.error(
            "Failed to create schedule in Temporal, rolling back database transaction",
            {
              scheduleId: schedule.id,
              organizationId,
              temporalError:
                temporalError instanceof Error
                  ? temporalError.message
                  : "Unknown error",
            },
          );

          // Transaction will automatically rollback when we throw
          throw APIError.internal(
            `Failed to create schedule in Temporal: ${temporalError instanceof Error ? temporalError.message : "Unknown error"}`,
          );
        }
      } else {
        log.info(
          "Schedule created in database only (inactive or no configuration)",
          {
            scheduleId: schedule.id,
            organizationId,
          },
        );

        return mapToResponseDto(schedule);
      }
    });
  },

  update: async (organizationId, id, data: Omit<UpdateScheduleDto, "id">) => {
    const authData = getAuthDataOrThrow();

    const existingSchedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId,
        ...notDeleted,
      },
    });

    if (!existingSchedule) {
      throw APIError.notFound("Schedule not found");
    }

    const updateData: ScheduleUpdateInput = {
      ...(data.flowId !== undefined && { flowId: data.flowId }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.configuration !== undefined && {
        configuration: data.configuration as any,
      }),
      updatedBy: authData.userID,
    };

    // Use transaction to ensure consistency between database and Temporal
    return await prisma.$transaction(async (tx) => {
      // Update in database first
      const schedule = await tx.schedule.update({
        where: {
          scheduleId: {
            organizationId: organizationId,
            id: id,
          },
        },
        data: updateData,
      });

      // Handle Temporal updates - REQUIRED operations
      const wasActive = existingSchedule.isActive;
      const isNowActive = schedule.isActive;
      const newConfiguration = data.configuration;

      try {
        if (wasActive && !isNowActive) {
          // Schedule was deactivated - pause in Temporal
          await TemporalScheduleService.pauseSchedule(
            organizationId,
            id,
            "Schedule deactivated",
          );
          log.info("Schedule paused in Temporal due to deactivation", {
            scheduleId: id,
            organizationId,
          });
        } else if (!wasActive && isNowActive && newConfiguration) {
          // Schedule was activated - try unpause first, create if needed
          try {
            await TemporalScheduleService.unpauseSchedule(
              organizationId,
              id,
              "Schedule reactivated",
            );
            log.info("Schedule unpaused in Temporal due to reactivation", {
              scheduleId: id,
              organizationId,
            });
          } catch (unpauseError) {
            // If unpause failed, try to create the schedule
            const temporalScheduleId =
              await TemporalScheduleService.createSchedule(
                organizationId,
                id,
                newConfiguration,
              );

            // Only update temporalName if it's not already set
            if (!schedule.temporalName) {
              await tx.schedule.update({
                where: {
                  scheduleId: {
                    organizationId: organizationId,
                    id: id,
                  },
                },
                data: { temporalName: temporalScheduleId },
              });
            }

            log.info("Schedule created in Temporal due to activation", {
              scheduleId: id,
              organizationId,
              temporalScheduleId,
            });
          }
        } else if (isNowActive && newConfiguration) {
          // Schedule is active and configuration might have changed - try update first, create if needed
          try {
            await TemporalScheduleService.updateSchedule(
              organizationId,
              id,
              newConfiguration,
            );
            log.info("Schedule updated in Temporal", {
              scheduleId: id,
              organizationId,
            });
          } catch (updateError) {
            // If update failed, try to create the schedule
            const temporalScheduleId =
              await TemporalScheduleService.createSchedule(
                organizationId,
                id,
                newConfiguration,
              );

            // Only update temporalName if it's not already set
            if (!schedule.temporalName) {
              await tx.schedule.update({
                where: {
                  scheduleId: {
                    organizationId: organizationId,
                    id: id,
                  },
                },
                data: { temporalName: temporalScheduleId },
              });
            }

            log.info("Schedule created in Temporal (was missing)", {
              scheduleId: id,
              organizationId,
              temporalScheduleId,
            });
          }
        }

        log.info("Schedule updated", {
          scheduleId: schedule.id,
          organizationId,
        });
        return mapToResponseDto(schedule);
      } catch (temporalError) {
        log.error(
          "Failed to sync schedule with Temporal, rolling back database transaction",
          {
            scheduleId: id,
            organizationId,
            temporalError:
              temporalError instanceof Error
                ? temporalError.message
                : "Unknown error",
          },
        );

        // Transaction will automatically rollback when we throw
        throw APIError.internal(
          `Failed to sync schedule with Temporal: ${temporalError instanceof Error ? temporalError.message : "Unknown error"}`,
        );
      }
    });
  },

  delete: async (organizationId, id) => {
    const authData = getAuthDataOrThrow();

    const existingSchedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId,
        ...notDeleted,
      },
    });

    if (!existingSchedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Use transaction to ensure consistency between database and Temporal
    return await prisma.$transaction(async (tx) => {
      try {
        // Soft delete in database first
        const deletedSchedule = await tx.schedule.update({
          where: {
            scheduleId: {
              organizationId: organizationId,
              id: id,
            },
          },
          data: {
            deletedAt: new Date(),
            deletedBy: authData.userID,
          },
        });

        // Delete from Temporal - REQUIRED
        await TemporalScheduleService.deleteSchedule(organizationId, id);
        log.info("Schedule deleted from both database and Temporal", {
          scheduleId: id,
          organizationId,
        });

        return mapToResponseDto(deletedSchedule);
      } catch (temporalError) {
        log.error(
          "Failed to delete schedule from Temporal, rolling back database transaction",
          {
            scheduleId: id,
            organizationId,
            temporalError:
              temporalError instanceof Error
                ? temporalError.message
                : "Unknown error",
          },
        );

        // Transaction will automatically rollback when we throw
        throw APIError.internal(
          `Failed to delete schedule from Temporal: ${temporalError instanceof Error ? temporalError.message : "Unknown error"}`,
        );
      }
    });
  },

  pause: async (organizationId, id) => {
    const authData = getAuthDataOrThrow();

    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Use transaction to ensure consistency between database and Temporal
    return await prisma.$transaction(async (tx) => {
      try {
        // Update database first
        await tx.schedule.update({
          where: {
            scheduleId: {
              organizationId: organizationId,
              id: id,
            },
          },
          data: {
            isActive: false,
            updatedBy: authData.userID,
          },
        });

        // Pause in Temporal - REQUIRED
        await TemporalScheduleService.pauseSchedule(
          organizationId,
          id,
          "Schedule paused via API",
        );

        log.info("Schedule paused in both database and Temporal", {
          scheduleId: id,
          organizationId,
        });

        return true;
      } catch (temporalError) {
        log.error(
          "Failed to pause schedule in Temporal, rolling back database transaction",
          {
            scheduleId: id,
            organizationId,
            temporalError:
              temporalError instanceof Error
                ? temporalError.message
                : "Unknown error",
          },
        );

        // Transaction will automatically rollback when we throw
        throw APIError.internal(
          `Failed to pause schedule in Temporal: ${temporalError instanceof Error ? temporalError.message : "Unknown error"}`,
        );
      }
    });
  },

  unpause: async (organizationId, id) => {
    const authData = getAuthDataOrThrow();

    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Use transaction to ensure consistency between database and Temporal
    return await prisma.$transaction(async (tx) => {
      try {
        // Update database first
        await tx.schedule.update({
          where: {
            scheduleId: {
              organizationId: organizationId,
              id: id,
            },
          },
          data: {
            isActive: true,
            updatedBy: authData.userID,
          },
        });

        // Unpause in Temporal - REQUIRED
        // Try to unpause directly first
        try {
          await TemporalScheduleService.unpauseSchedule(
            organizationId,
            id,
            "Schedule unpaused via API",
          );
          log.info("Schedule unpaused in both database and Temporal", {
            scheduleId: id,
            organizationId,
          });
        } catch (unpauseError: any) {
          // If unpause failed, it might be because the schedule doesn't exist
          // Try to create it if we have configuration
          if (schedule.configuration) {
            const temporalScheduleId =
              await TemporalScheduleService.createSchedule(
                organizationId,
                id,
                schedule.configuration as unknown as ScheduleConfiguration,
              );

            // Only update temporalName if it's not already set
            if (!schedule.temporalName) {
              await tx.schedule.update({
                where: {
                  scheduleId: {
                    organizationId: organizationId,
                    id: id,
                  },
                },
                data: { temporalName: temporalScheduleId },
              });
            }

            log.info(
              "Schedule created in Temporal during unpause (was missing)",
              {
                scheduleId: id,
                organizationId,
                temporalScheduleId,
              },
            );
          } else {
            log.error(
              "Failed to unpause schedule in Temporal and no configuration available for recreation",
              {
                scheduleId: id,
                organizationId,
                error: unpauseError.message,
              },
            );
            throw unpauseError; // Re-throw the original error
          }
        }

        return true;
      } catch (temporalError) {
        log.error(
          "Failed to unpause schedule, rolling back database transaction",
          {
            scheduleId: id,
            organizationId,
            temporalError:
              temporalError instanceof Error
                ? temporalError.message
                : "Unknown error",
          },
        );

        // Transaction will automatically rollback when we throw
        throw APIError.internal(
          `Failed to unpause schedule: ${temporalError instanceof Error ? temporalError.message : "Unknown error"}`,
        );
      }
    });
  },

  trigger: async (organizationId, id) => {
    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Trigger in Temporal - REQUIRED
    await TemporalScheduleService.triggerSchedule(organizationId, id);
    log.info("Schedule triggered in Temporal", {
      scheduleId: id,
      organizationId,
    });

    return true;
  },

  sync: async (organizationId, id) => {
    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Sync state between DB and Temporal
    const syncResult = await TemporalScheduleService.syncScheduleState(
      organizationId,
      id,
      schedule.isActive,
      schedule.configuration as unknown as ScheduleConfiguration,
    );

    log.info("Schedule state synchronized", {
      scheduleId: id,
      organizationId,
      syncResult,
    });

    return syncResult;
  },
};

function mapToResponseDto(schedule: any): ScheduleResponseDto {
  return {
    id: schedule.id,
    organizationId: schedule.organizationId,
    flowId: schedule.flowId,
    isActive: schedule.isActive,
    temporalName: schedule.temporalName,
    configuration: schedule.configuration,
    createdAt: schedule.createdAt,
    createdBy: schedule.createdBy,
    updatedAt: schedule.updatedAt,
    updatedBy: schedule.updatedBy,
  };
}
