import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { prisma } from "@/db/connection";
import type { ScheduleService } from "./scheduler.interfaces";
import { CreateScheduleDto } from "./dto/create-schedule.dto";
import { ListSchedulesDto } from "./dto/list-schedules.dto";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";
import { ScheduleResponseDto } from "./dto/schedule-response.dto";
import { TemporalScheduleService } from "./temporal/service";
import {
  ScheduleCreateInput,
  ScheduleOrderByWithRelationInput,
  ScheduleUpdateInput,
  ScheduleWhereInput,
} from "@/db/client/models";

const notDeleted = {
  deletedAt: null,
};

export const scheduleService: ScheduleService<ScheduleResponseDto> = {
  findMany: async (
    tenantId,
    { page = 1, flowId, isActive }: ListSchedulesDto,
  ) => {
    const where: ScheduleWhereInput = {
      tenantId,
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
      tenantId,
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
        tenantId: d.tenantId,
        flowId: d.flowId,
      })),
    });

    return {
      data: data.map(mapToResponseDto),
      total,
    };
  },

  findById: async (tenantId, id) => {
    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        tenantId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    return mapToResponseDto(schedule);
  },

  create: async (tenantId, data: CreateScheduleDto) => {
    // const authData = getAuthDataOrThrow();

    const createData: ScheduleCreateInput = {
      tenant: { connect: { id: tenantId } },
      flowId: data.flowId,
      isActive: data.isActive ?? true,
      configuration: data.configuration as any, // Prisma JSON type
      createdBy: "00000000-0000-0000-0000-000000000002", // authData.userID,
    };

    // Create schedule in database first
    const schedule = await prisma.schedule.create({
      data: createData,
    });

    // If schedule is active, create it in Temporal - REQUIRED
    if (schedule.isActive && data.configuration) {
      const temporalScheduleId = await TemporalScheduleService.createSchedule(
        tenantId,
        schedule.id,
        data.configuration,
      );

      // Update the database record with the generated temporal schedule ID
      await prisma.schedule.update({
        where: { id: schedule.id },
        data: { temporalName: temporalScheduleId },
      });

      log.info("Schedule created in both database and Temporal", {
        scheduleId: schedule.id,
        tenantId,
        temporalScheduleId,
      });
    } else {
      log.info(
        "Schedule created in database only (inactive or no configuration)",
        {
          scheduleId: schedule.id,
          tenantId,
        },
      );
    }

    return mapToResponseDto(schedule);
  },

  update: async (tenantId, id, data: Omit<UpdateScheduleDto, "id">) => {
    // const authData = getAuthDataOrThrow();

    const existingSchedule = await prisma.schedule.findFirst({
      where: {
        id,
        tenantId,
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
      updatedBy: "00000000-0000-0000-0000-000000000002", // authData.userID,
    };

    // Update in database
    const schedule = await prisma.schedule.update({
      where: {
        id,
      },
      data: updateData,
    });

    // Handle Temporal updates - REQUIRED operations
    const wasActive = existingSchedule.isActive;
    const isNowActive = schedule.isActive;
    const newConfiguration = data.configuration;

    if (wasActive && !isNowActive) {
      // Schedule was deactivated - pause in Temporal
      await TemporalScheduleService.pauseSchedule(
        tenantId,
        id,
        "Schedule deactivated",
      );
      log.info("Schedule paused in Temporal due to deactivation", {
        scheduleId: id,
        tenantId,
      });
    } else if (!wasActive && isNowActive && newConfiguration) {
      // Schedule was activated - try unpause first, create if needed
      try {
        await TemporalScheduleService.unpauseSchedule(
          tenantId,
          id,
          "Schedule reactivated",
        );
        log.info("Schedule unpaused in Temporal due to reactivation", {
          scheduleId: id,
          tenantId,
        });
      } catch (unpauseError) {
        // If unpause failed, try to create the schedule
        const temporalScheduleId = await TemporalScheduleService.createSchedule(
          tenantId,
          id,
          newConfiguration,
        );

        // Update the database with the temporal schedule ID
        await prisma.schedule.update({
          where: { id },
          data: { temporalName: temporalScheduleId },
        });

        log.info("Schedule created in Temporal due to activation", {
          scheduleId: id,
          tenantId,
          temporalScheduleId,
        });
      }
    } else if (isNowActive && newConfiguration) {
      // Schedule is active and configuration might have changed - try update first, create if needed
      try {
        await TemporalScheduleService.updateSchedule(
          tenantId,
          id,
          newConfiguration,
        );
        log.info("Schedule updated in Temporal", {
          scheduleId: id,
          tenantId,
        });
      } catch (updateError) {
        // If update failed, try to create the schedule
        const temporalScheduleId = await TemporalScheduleService.createSchedule(
          tenantId,
          id,
          newConfiguration,
        );

        // Update the database with the temporal schedule ID
        await prisma.schedule.update({
          where: { id },
          data: { temporalName: temporalScheduleId },
        });

        log.info("Schedule created in Temporal (was missing)", {
          scheduleId: id,
          tenantId,
          temporalScheduleId,
        });
      }
    }

    log.info("Schedule updated", { scheduleId: schedule.id, tenantId });
    return mapToResponseDto(schedule);
  },

  delete: async (tenantId, id) => {
    // const authData = getAuthDataOrThrow();

    const existingSchedule = await prisma.schedule.findFirst({
      where: {
        id,
        tenantId,
        ...notDeleted,
      },
    });

    if (!existingSchedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Delete from Temporal first - REQUIRED
    await TemporalScheduleService.deleteSchedule(tenantId, id);
    log.info("Schedule deleted from Temporal", { scheduleId: id, tenantId });

    // Soft delete in database
    const deletedSchedule = await prisma.schedule.update({
      where: {
        id,
      },
      data: {
        deletedAt: new Date(),
        deletedBy: "00000000-0000-0000-0000-000000000002", // authData.userID,
      },
    });

    log.info("Schedule deleted", { scheduleId: id, tenantId });
    return mapToResponseDto(deletedSchedule);
  },

  pause: async (tenantId, id) => {
    // const authData = getAuthDataOrThrow();

    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        tenantId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Update database first
    await prisma.schedule.update({
      where: {
        id,
      },
      data: {
        isActive: false,
        updatedBy: "00000000-0000-0000-0000-000000000002", // authData.userID,
      },
    });

    // Pause in Temporal - REQUIRED
    await TemporalScheduleService.pauseSchedule(
      tenantId,
      id,
      "Schedule paused via API",
    );
    log.info("Schedule paused in both database and Temporal", {
      scheduleId: id,
      tenantId,
    });

    return true;
  },

  unpause: async (tenantId, id) => {
    // const authData = getAuthDataOrThrow();

    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        tenantId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Update database first
    await prisma.schedule.update({
      where: {
        id,
      },
      data: {
        isActive: true,
        updatedBy: "00000000-0000-0000-0000-000000000002", // authData.userID,
      },
    });

    // Unpause in Temporal - REQUIRED
    // Try to unpause directly first
    try {
      await TemporalScheduleService.unpauseSchedule(
        tenantId,
        id,
        "Schedule unpaused via API",
      );
      log.info("Schedule unpaused in both database and Temporal", {
        scheduleId: id,
        tenantId,
      });
    } catch (error: any) {
      // If unpause failed, it might be because the schedule doesn't exist
      // Try to create it if we have configuration
      if (schedule.configuration) {
        const temporalScheduleId = await TemporalScheduleService.createSchedule(
          tenantId,
          id,
          schedule.configuration as any,
        );

        // Update the database with the temporal schedule ID
        await prisma.schedule.update({
          where: { id },
          data: { temporalName: temporalScheduleId },
        });

        log.info("Schedule created in Temporal during unpause (was missing)", {
          scheduleId: id,
          tenantId,
          temporalScheduleId,
        });
      } else {
        log.error(
          "Failed to unpause schedule in Temporal and no configuration available for recreation",
          {
            scheduleId: id,
            tenantId,
            error: error.message,
          },
        );
        throw error; // Re-throw the original error
      }
    }

    return true;
  },

  trigger: async (tenantId, id) => {
    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        tenantId,
        ...notDeleted,
      },
    });

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // Trigger in Temporal - REQUIRED
    await TemporalScheduleService.triggerSchedule(tenantId, id);
    log.info("Schedule triggered in Temporal", { scheduleId: id, tenantId });

    return true;
  },
};

function mapToResponseDto(schedule: any): ScheduleResponseDto {
  return {
    id: schedule.id,
    tenantId: schedule.tenantId,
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
