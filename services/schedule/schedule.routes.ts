import { api } from "encore.dev/api";
import { ScheduleController } from "./schedule.controller";
import { CreateScheduleDto } from "./dto/create-schedule.dto";
import { ListSchedulesDto } from "./dto/list-schedules.dto";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";
import { ScheduleByIdDto } from "./dto/schedule-by-id.dto";
import { ScheduleActionDto } from "./dto/schedule-action.dto";
import { ScheduleResponseDto } from "./dto/schedule-response.dto";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";

/**
 * List schedules
 */
export const listSchedules = api<
  ListSchedulesDto,
  PaginatedListResponse<ScheduleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/schedule",
  },
  ScheduleController.listSchedules,
);

/**
 * Get schedule by ID
 * Optional query parameter: ?includeTemporal=true to include Temporal runtime state
 */
export const getSchedule = api<
  ScheduleByIdDto,
  SingleResponse<ScheduleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/schedule/:id",
  },
  ScheduleController.getSchedule,
);

/**
 * Create a new schedule
 */
export const createSchedule = api<
  CreateScheduleDto,
  SingleResponse<ScheduleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/schedule",
  },
  ScheduleController.createSchedule,
);

/**
 * Update schedule by ID
 */
export const updateSchedule = api<
  UpdateScheduleDto,
  SingleResponse<ScheduleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PUT",
    path: "/schedule/:id",
  },
  ScheduleController.updateSchedule,
);

/**
 * Delete schedule by ID
 */
export const deleteSchedule = api<ScheduleByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/schedule/:id",
  },
  ScheduleController.deleteSchedule,
);

/**
 * Pause a schedule
 */
export const pauseSchedule = api<ScheduleActionDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/schedule/:id/pause",
  },
  ScheduleController.pauseSchedule,
);

/**
 * Unpause a schedule
 */
export const unpauseSchedule = api<ScheduleActionDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/schedule/:id/unpause",
  },
  ScheduleController.unpauseSchedule,
);

/**
 * Trigger a schedule manually
 */
export const triggerSchedule = api<ScheduleActionDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/schedule/:id/trigger",
  },
  ScheduleController.triggerSchedule,
);

/**
 * Sync schedule state between database and Temporal
 */
export const syncScheduleState = api<ScheduleByIdDto, SingleResponse<any>>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/schedule/:id/sync",
  },
  ScheduleController.syncScheduleState,
);
