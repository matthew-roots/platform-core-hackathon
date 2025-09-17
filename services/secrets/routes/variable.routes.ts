import { api } from "encore.dev/api";
import { VariableController } from "../controllers/variable.controller";
import type { ResolveVariablesResponseDto } from "../dto/variable-resolution.dto";
import type {
  UpsertVariableRequestDto,
  ListVariablesRequestDto,
  VariableResponseDto,
} from "../dto/api-types.dto";
import type { PaginatedListResponse } from "@roots-ai/platform-types/responses";

export const upsertVariable = api(
  {
    method: "PUT",
    path: "/environments/:environmentId/variables",
    auth: true,
    expose: true,
  },
  async (req: UpsertVariableRequestDto): Promise<VariableResponseDto> => {
    return await VariableController.upsertVariable(req);
  },
);

export const listVariables = api(
  {
    method: "GET",
    path: "/environments/:environmentId/variables",
    auth: true,
    expose: true,
  },
  async (
    req: ListVariablesRequestDto,
  ): Promise<PaginatedListResponse<VariableResponseDto>> => {
    return await VariableController.listVariables(req);
  },
);

export const resolveVariables = api(
  {
    method: "GET",
    path: "/environments/:environmentId/resolve",
    auth: true,
    expose: true,
  },
  async (req: {
    environmentId: string;
    workspaceId?: string;
    projectId?: string;
    flowId?: string;
  }): Promise<ResolveVariablesResponseDto> => {
    return await VariableController.resolveVariables(req);
  },
);
