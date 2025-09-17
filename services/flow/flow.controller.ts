import log from "encore.dev/log";
import type { CreateFlowDto } from "./dto/create-flow.dto";
import type { FlowResponseDto } from "./dto/flow-response.dto";
import { flowService } from "./flow.service";
import { singleResponse } from "@roots-ai/platform-libraries/utils/utils";
import type { SingleResponse } from "@roots-ai/platform-types/responses";

export class FlowController {
  static async createFlow(
    req: CreateFlowDto,
  ): Promise<SingleResponse<FlowResponseDto>> {
    log.info("Creating new flow", { name: req.name });

    try {
      const flow = await flowService.create(req);
      log.info("Flow created successfully", {
        flowId: flow.id,
        name: flow.name,
      });

      return singleResponse({ data: flow });
    } catch (error) {
      log.error("Failed to create flow", {
        error: error instanceof Error ? error.message : "Unknown error",
        requestData: req,
      });
      throw error;
    }
  }

  static async getFlowById(
    flowId: string,
  ): Promise<SingleResponse<FlowResponseDto>> {
    log.info("Fetching flow by ID", { flowId });

    try {
      const flow = await flowService.getById(flowId);
      log.info("Flow fetched successfully", {
        flowId: flow.id,
        name: flow.name,
      });

      return singleResponse({ data: flow });
    } catch (error) {
      log.error("Failed to fetch flow", {
        error: error instanceof Error ? error.message : "Unknown error",
        flowId,
      });
      throw error;
    }
  }
}
