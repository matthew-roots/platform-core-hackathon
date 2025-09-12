import { api, Query } from "encore.dev/api";
import { VariableController } from "../controllers/variable.controller";
import type {
  ResolveVariablesResponseDto,
  VariableScope,
} from "../dto/variable-resolution.dto";
import type {
  UpsertVariableRequestDto,
  UpsertVariableResponseDto,
} from "../dto/api-types.dto";

export const upsertVariable = api(
  {
    method: "PUT",
    path: "/environments/:environmentId/variables",
    auth: true,
    expose: true,
  },
  async (req: UpsertVariableRequestDto): Promise<UpsertVariableResponseDto> => {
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
  async (req: {
    environmentId: string;
    scope?: Query<VariableScope>;
    includeSecrets?: Query<boolean>;
  }): Promise<{
    variables: Array<{
      key: string;
      scope: string;
      varId: string;
      version: number;
      createdAt: string;
    }>;
  }> => {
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
