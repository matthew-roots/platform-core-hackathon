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
import { scheduleService } from "./schedule.service";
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
      organizationId: authData.organizationId,
      page,
      flowId,
      isActive,
    });

    const { data, total } = await scheduleService.findMany(
      authData.organizationId,
      {
        page,
        flowId,
        isActive,
      },
    );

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

    const schedule = await scheduleService.create(
      authData.organizationId,
      data,
    );
    return singleResponse<ScheduleResponseDto>({ data: schedule });
  }

  @ApiPermission(scheduleEntity, "read")
  static async getSchedule({ id, includeTemporal }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    const schedule = await scheduleService.findById(
      authData.organizationId,
      id,
    );

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    // If temporal details are requested, fetch and add them
    if (includeTemporal) {
      const temporalDetails = await TemporalScheduleService.getScheduleDetails(
        authData.organizationId,
        id,
      );

      if (temporalDetails) {
        schedule.temporal = {
          scheduleId: temporalDetails.scheduleId,
          state: temporalDetails.state,
          runtimeSpec: temporalDetails.spec,
          runtimePolicies: temporalDetails.policies,
          workflowDetails: {
            workflowId: temporalDetails.action.args?.[0]?.workflowId || "",
            workflowType: temporalDetails.action.workflowType || "",
            taskQueue: temporalDetails.action.taskQueue || "",
          },
          info: temporalDetails.info,
        };
      }
    }

    return singleResponse<ScheduleResponseDto>({ data: schedule });
  }

  @ApiPermission(scheduleEntity, "update")
  static async updateSchedule({ id, ...data }: UpdateScheduleDto) {
    const authData = getAuthDataOrThrow();

    const schedule = await scheduleService.update(
      authData.organizationId,
      id,
      data,
    );
    return singleResponse<ScheduleResponseDto>({ data: schedule });
  }

  @ApiPermission(scheduleEntity, "delete")
  static async deleteSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.delete(authData.organizationId, id);
    return noContentResponse();
  }

  @ApiPermission(scheduleEntity, "update")
  static async pauseSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.pause(authData.organizationId, id);
    return noContentResponse();
  }

  @ApiPermission(scheduleEntity, "update")
  static async unpauseSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.unpause(authData.organizationId, id);
    return noContentResponse();
  }

  @ApiPermission(scheduleEntity, "read")
  static async triggerSchedule({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    await scheduleService.trigger(authData.organizationId, id);
    return noContentResponse();
  }

  static async syncScheduleState({ id }: ScheduleByIdDto) {
    const authData = getAuthDataOrThrow();

    const schedule = await scheduleService.findById(
      authData.organizationId,
      id,
    );

    if (!schedule) {
      throw APIError.notFound("Schedule not found");
    }

    const syncResult = await TemporalScheduleService.syncScheduleState(
      authData.organizationId,
      id,
      schedule.isActive,
      schedule.configuration,
    );

    return singleResponse({ data: syncResult });
  }
}
