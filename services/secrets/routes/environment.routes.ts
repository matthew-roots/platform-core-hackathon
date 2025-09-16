import { api } from "encore.dev/api";
import { EnvironmentController } from "../controllers/environment.controller";
import type { CreateEnvironmentRequestDto } from "../dto/create-environment.dto";
import type { UpdateEnvironmentRequestDto } from "../dto/update-environment.dto";
import type { ListEnvironmentsRequestDto } from "../dto/list-environments.dto";
import type { EnvironmentResponseDto } from "../dto/environment-response.dto";
import type { PaginatedListResponse } from "@roots-ai/platform-types/responses";

export const createEnvironment = api(
  {
    method: "POST",
    path: "/environments",
    auth: true,
    expose: true,
  },
  async (
    req: CreateEnvironmentRequestDto,
  ): Promise<{ success: boolean; environmentId: string }> => {
    return await EnvironmentController.createEnvironment(req);
  },
);

export const listEnvironments = api(
  {
    method: "GET",
    path: "/environments",
    auth: true,
    expose: true,
  },
  async (
    req: ListEnvironmentsRequestDto,
  ): Promise<PaginatedListResponse<EnvironmentResponseDto>> => {
    return await EnvironmentController.listEnvironmentsPaginated(req);
  },
);

/**
 * Get a single environment
 */
export const getEnvironment = api(
  {
    expose: true,
    auth: true,
    method: "GET",
    path: "/environments/:environmentId",
  },
  async ({
    environmentId,
  }: {
    environmentId: string;
  }): Promise<EnvironmentResponseDto> => {
    return await EnvironmentController.getEnvironment(environmentId);
  },
);

/**
 * Update an environment
 */
export const updateEnvironment = api(
  {
    expose: true,
    auth: true,
    method: "PUT",
    path: "/environments/:environmentId",
  },
  async (
    req: UpdateEnvironmentRequestDto & { environmentId: string },
  ): Promise<EnvironmentResponseDto> => {
    const { environmentId, ...updateData } = req;
    return await EnvironmentController.updateEnvironment(
      environmentId,
      updateData,
    );
  },
);

/**
 * Delete an environment
 */
export const deleteEnvironment = api(
  {
    expose: true,
    auth: true,
    method: "DELETE",
    path: "/environments/:environmentId",
  },
  async ({ environmentId }: { environmentId: string }): Promise<void> => {
    await EnvironmentController.deleteEnvironment(environmentId);
  },
);
