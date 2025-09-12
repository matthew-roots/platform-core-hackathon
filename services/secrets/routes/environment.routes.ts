import { api } from "encore.dev/api";
import { EnvironmentController } from "../controllers/environment.controller";
import type { CreateEnvironmentRequestDto } from "../dto/api-types.dto";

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
  async (): Promise<{
    environments: Array<{
      environmentId: string;
      name: string;
      description?: string;
      createdBy: string;
      createdAt: string;
    }>;
  }> => {
    return await EnvironmentController.listEnvironments();
  },
);
