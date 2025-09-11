import { scheduleEntity } from "@roots-ai/platform-libraries/permissions/entities";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import { APIError } from "encore.dev/api";
import log from "encore.dev/log";
import { scheduleService } from "./scheduler.service";
import { TemporalScheduleService } from "./temporal/service";
import { CreateScheduleDto } from "./dto/create-schedule.dto";
import { ListSchedulesDto } from "./dto/list-schedules.dto";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";
import { ScheduleByIdDto } from "./dto/schedule-by-id.dto";
import { ScheduleResponseDto } from "./dto/schedule-response.dto";

export class ScheduleController {
  @ApiPermission(scheduleEntity, "list")
  static async listSchedules({ page = 1, flowId, isActive }: ListSchedulesDto) {
    const authData = getAuthDataOrThrow();

    log.info("List schedules request", {
      tenantId: authData.tenantId,
      page,
      flowId,
      isActive,
    });

    const { data, total } = await scheduleService.findMany(authData.tenantId, {
      page,
      flowId,
      isActive,
    });

    log.info("List schedules response", {
      dataCount: data.length,
      total,
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<ScheduleResponseDto>(response);
  }

  @ApiPermission(scheduleEntity, "create")
  static async createSchedule(data: CreateScheduleDto) {
    const authData = getAuthDataOrThrow();

    const schedule = await scheduleService.create(authData.tenantId, data);
    return singleResponse<ScheduleResponseDto>({ data: schedule });
  }

  @ApiPermission(scheduleEntity, "read")
  static async getSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    const schedule = await scheduleService.findById(authData.tenantId, id);
    return singleResponse<ScheduleResponseDto>({ data: schedule });
  }

  @ApiPermission(scheduleEntity, "update")
  static async updateSchedule({ id, ...data }: UpdateScheduleDto) {
    const authData = getAuthDataOrThrow();

    const schedule = await scheduleService.update(authData.tenantId, id, data);
    return singleResponse<ScheduleResponseDto>({ data: schedule });
  }

  @ApiPermission(scheduleEntity, "delete")
  static async deleteSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.delete(authData.tenantId, id);
    return noContentResponse();
  }

  @ApiPermission(scheduleEntity, "update")
  static async pauseSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.pause(authData.tenantId, id);
    return noContentResponse();
  }

  @ApiPermission(scheduleEntity, "update")
  static async unpauseSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.unpause(authData.tenantId, id);
    return noContentResponse();
  }

  @ApiPermission(scheduleEntity, "update")
  static async triggerSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.trigger(authData.tenantId, id);
    return noContentResponse();
  }

  @ApiPermission(scheduleEntity, "read")
  static async getScheduleTemporalDetails({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    const details = await TemporalScheduleService.getScheduleDetails(
      authData.tenantId,
      id,
    );

    if (!details) {
      throw APIError.notFound("Temporal schedule not found");
    }

    return singleResponse({ data: details });
  }

  @ApiPermission(scheduleEntity, "update")
  static async syncScheduleState({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    const schedule = await scheduleService.findById(authData.tenantId, id);

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    const syncResult = await TemporalScheduleService.syncScheduleState(
      authData.tenantId,
      id,
      schedule.isActive,
      schedule.configuration,
    );

    return singleResponse({ data: syncResult });
  }
}
