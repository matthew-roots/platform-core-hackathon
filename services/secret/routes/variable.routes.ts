import { api } from "encore.dev/api";
import { VariableController } from "../controllers/variable.controller";
import type { ResolveVariablesResponseDto } from "../dto/resolve-variables-response.dto";
import type { UpsertVariableRequestDto } from "../dto/upsert-variable.dto";
import type { ListVariablesRequestDto } from "../dto/list-variables.dto";
import type { VariableResponseDto } from "../dto/variable-response.dto";
import type { VariableVersionResponseDto } from "../dto/variable-version-response.dto";
import type { GetVariableVersionRequestDto } from "../dto/get-variable-version.dto";
import type { PaginatedListResponse } from "@roots-ai/platform-types/responses";

export const upsertVariable = api(
  {
    method: "PUT",
    path: "/environment/:environmentId/variable",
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
    path: "/environment/:environmentId/variables",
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
    path: "/environment/:environmentId/resolve",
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

export const getVariableVersion = api(
  {
    method: "GET",
    path: "/environment/:environmentId/variable/:varId/version/:version",
    auth: true,
    expose: true,
  },
  async (
    req: GetVariableVersionRequestDto,
  ): Promise<VariableVersionResponseDto> => {
    return await VariableController.getVariableVersion(req);
  },
);
