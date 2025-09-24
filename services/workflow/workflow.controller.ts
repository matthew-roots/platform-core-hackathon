import log from "encore.dev/log";
import { singleResponse } from "@roots-ai/platform-libraries/utils/utils";
import type {
  WorkflowStatusRequestDto,
  WorkflowStatusResponseDto,
} from "./dto/workflow-status.dto";
import type {
  WorkflowExecutionRequestDto,
  WorkflowExecutionResponseDto,
} from "./dto/workflow-execution.dto";
import type { SingleResponse } from "@roots-ai/platform-types/responses";
import { workflowService } from "./workflow.service";

export class WorkflowController {
  static async getWorkflowStatus(
    params: WorkflowStatusRequestDto,
  ): Promise<SingleResponse<WorkflowStatusResponseDto>> {
    log.info("Getting workflow status", { workflowId: params.workflowId });

    try {
      const data = await workflowService.getWorkflowStatus(params);
      log.info("Workflow status retrieved successfully", {
        workflowId: data.workflowId,
      });

      return singleResponse({ data });
    } catch (error) {
      log.error("Failed to retrieve workflow status", {
        error: error instanceof Error ? error.message : "Unknown error",
        workflowId: params.workflowId,
      });
      const message = error instanceof Error ? error.message : "Unknown error";
      throw new Error(`Failed to retrieve workflow status: ${message}`);
    }
  }

  static async executeWorkflow(
    request: WorkflowExecutionRequestDto,
  ): Promise<SingleResponse<WorkflowExecutionResponseDto>> {
    log.info("Executing workflow", { hasWorkflowJson: !!request.workflowJson });

    try {
      const data = await workflowService.executeWorkflow(request);
      log.info("Workflow execution started successfully", {
        workflowId: data.workflowId,
        status: data.status,
      });

      return singleResponse({ data });
    } catch (error) {
      log.error("Failed to start workflow", {
        error: error instanceof Error ? error.message : "Unknown error",
        requestData: {
          hasWorkflowJson: !!request.workflowJson,
          hasVariables: !!request.variables,
        },
      });
      const message = error instanceof Error ? error.message : "Unknown error";
      throw new Error(`Failed to start workflow: ${message}`);
    }
  }
}
