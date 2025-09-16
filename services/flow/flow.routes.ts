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
    auth: false,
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
    auth: false,
    expose: true,
  },
  async (req) => FlowController.getFlowById(req.flowId),
);
