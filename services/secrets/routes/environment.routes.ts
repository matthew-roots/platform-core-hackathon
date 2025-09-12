import { api } from "encore.dev/api";
import { EnvironmentController } from "../controllers/environment.controller";
import type {
  CreateEnvironmentRequestDto,
  ListEnvironmentsRequestDto,
  EnvironmentResponseDto,
} from "../dto/api-types.dto";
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
