import { api } from "encore.dev/api";
import type {
  WorkflowStatusRequestDto,
  WorkflowStatusResponseDto,
} from "./dto/workflow-status.dto";
import type {
  WorkflowExecutionRequestDto,
  WorkflowExecutionResponseDto,
} from "./dto/workflow-execution.dto";
import type {
  FlowExecutionsRequestDto,
  FlowExecutionsResponseDto,
} from "./dto/flow-execution.dto";
import type {
  StepExecutionsRequestDto,
  StepExecutionsResponseDto,
} from "./dto/step-execution.dto";
import type { SingleResponse } from "@roots-ai/platform-types/responses";
import { WorkflowController } from "./workflow.controller";

export const getWorkflowStatus = api<
  WorkflowStatusRequestDto,
  SingleResponse<WorkflowStatusResponseDto>
>(
  {
    auth: false,
    expose: true,
    method: "GET",
    path: "/workflow/:workflowId",
  },
  WorkflowController.getWorkflowStatus,
);

export const executeWorkflow = api<
  WorkflowExecutionRequestDto,
  SingleResponse<WorkflowExecutionResponseDto>
>(
  {
    auth: false,
    expose: true,
    method: "POST",
    path: "/workflow/execute",
  },
  WorkflowController.executeWorkflow,
);

export const getFlowExecutions = api<
  FlowExecutionsRequestDto,
  SingleResponse<FlowExecutionsResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/workflow/flow/:flowId/executions",
  },
  WorkflowController.getFlowExecutions,
);

export const getStepExecutions = api<
  StepExecutionsRequestDto,
  SingleResponse<StepExecutionsResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/workflow/execution/:flowExecutionId/steps",
  },
  WorkflowController.getStepExecutions,
);
