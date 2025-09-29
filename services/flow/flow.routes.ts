import { api } from "encore.dev/api";
import type { CreateFlowDto } from "./dto/create-flow.dto";
import type { FlowResponseDto } from "./dto/flow-response.dto";
import type { SingleResponse } from "@roots-ai/platform-types/responses";
import { FlowController } from "./flow.controller";

// Flow creation endpoint
export const createFlow = api<CreateFlowDto, SingleResponse<FlowResponseDto>>(
  {
    method: "POST",
    path: "/flow/create",
    auth: true,
    expose: true,
  },
  FlowController.createFlow,
);

// Get flow by ID endpoint
export const getFlowById = api<
  { flowId: string },
  SingleResponse<FlowResponseDto>
>(
  {
    method: "GET",
    path: "/flow/:flowId",
    auth: true,
    expose: true,
  },
  async (req) => FlowController.getFlowById(req.flowId),
);

// List flows by project ID endpoint
export const listFlowsByProjectId = api<
  { projectId: string },
  SingleResponse<FlowResponseDto[]>
>(
  {
    method: "GET",
    path: "/project/:projectId/flows",
    auth: true,
    expose: true,
  },
  async (req) => FlowController.listFlowsByProjectId(req.projectId),
);

// Run flow endpoint
export const runFlow = api<
  { id: string; configurationId?: string; variables?: Record<string, any> },
  SingleResponse<{ executionId: string }>
>(
  {
    method: "POST",
    path: "/flow/:id/run",
    auth: true,
    expose: true,
  },
  FlowController.runFlow,
);
