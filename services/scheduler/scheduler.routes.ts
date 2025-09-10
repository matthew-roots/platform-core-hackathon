import { api } from "encore.dev/api";
import { ScheduleController } from "./scheduler.controller";
import { CreateScheduleDto } from "./dto/create-schedule.dto";
import { ListSchedulesDto } from "./dto/list-schedules.dto";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";
import { ScheduleByIdDto } from "./dto/schedule-by-id.dto";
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
    path: "/scheduler/schedules",
  },
  ScheduleController.listSchedules,
); /**
 * Get schedule by ID
 */
export const getSchedule = api<
  ScheduleByIdDto,
  SingleResponse<ScheduleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/scheduler/schedules/:id",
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
    path: "/scheduler/schedules",
  },
  ScheduleController.createSchedule,
);

/**
 * Update existing schedule
 */
export const updateSchedule = api<
  UpdateScheduleDto,
  SingleResponse<ScheduleResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PUT",
    path: "/scheduler/schedules/:id",
  },
  ScheduleController.updateSchedule,
);

/**
 * Delete a schedule
 */
export const deleteSchedule = api<ScheduleByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/scheduler/schedules/:id",
  },
  ScheduleController.deleteSchedule,
);

/**
 * Pause a schedule
 */
export const pauseSchedule = api<ScheduleByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/scheduler/schedules/:id/pause",
  },
  ScheduleController.pauseSchedule,
);

/**
 * Unpause a schedule
 */
export const unpauseSchedule = api<ScheduleByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/scheduler/schedules/:id/unpause",
  },
  ScheduleController.unpauseSchedule,
);

/**
 * Trigger a schedule manually
 */
export const triggerSchedule = api<ScheduleByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/scheduler/schedules/:id/trigger",
  },
  ScheduleController.triggerSchedule,
);

/**
 * Get Temporal schedule details
 */
export const getScheduleTemporalDetails = api<
  ScheduleByIdDto,
  SingleResponse<any>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/scheduler/schedules/:id/temporal",
  },
  ScheduleController.getScheduleTemporalDetails,
);

/**
 * Sync schedule state between database and Temporal
 */
export const syncScheduleState = api<ScheduleByIdDto, SingleResponse<any>>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/scheduler/schedules/:id/sync",
  },
  ScheduleController.syncScheduleState,
);

/**
 * Test Temporal connection
 */
export const testTemporalConnection = api(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/temporal/test-connection",
  },
  async (): Promise<{ status: string; message: string }> => {
    // TODO: Implement actual Temporal connection test
    // For now, return a placeholder response
    return {
      status: "success",
      message:
        "Temporal connection test not yet implemented - database layer ready",
    };
  },
);

interface TestResponse {
  success: boolean;
  data?: {
    id: string;
    tenantId: string;
    flowId?: string;
    isActive: boolean;
    temporalName?: string;
    configuration: any;
    createdAt: Date;
    createdBy: string;
    updatedAt?: Date;
    updatedBy?: string;
  };
  error?: string;
}
