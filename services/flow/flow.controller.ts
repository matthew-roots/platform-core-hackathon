import log from "encore.dev/log";
import type { CreateFlowDto } from "./dto/create-flow.dto";
import type { FlowResponseDto } from "./dto/flow-response.dto";
import type { RunFlowDto } from "./dto/run-flow.dto";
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

  static async listFlowsByProjectId(
    projectId: string,
  ): Promise<SingleResponse<FlowResponseDto[]>> {
    log.info("Fetching flows by project ID", { projectId });

    try {
      const flows = await flowService.listByProjectId(projectId);
      log.info("Flows fetched successfully", {
        projectId,
        flowCount: flows.length,
      });

      return singleResponse({ data: flows });
    } catch (error) {
      log.error("Failed to fetch flows for project", {
        error: error instanceof Error ? error.message : "Unknown error",
        projectId,
      });
      throw error;
    }
  }

  static async runFlow({
    id,
    configurationId,
    variables,
  }: RunFlowDto): Promise<SingleResponse<{ executionId: string }>> {
    log.info("Running flow", { flowId: id, configurationId });

    try {
      const executionId = await flowService.runFlow(id, {
        configurationId,
        variables,
      });

      log.info("Flow execution started successfully", {
        flowId: id,
        executionId,
      });

      return singleResponse({ data: { executionId } });
    } catch (error) {
      log.error("Failed to run flow", {
        error: error instanceof Error ? error.message : "Unknown error",
        flowId: id,
        configurationId,
      });
      throw error;
    }
  }
}
