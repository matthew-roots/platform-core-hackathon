import { Client, Connection } from "@temporalio/client";
import { APIError } from "encore.dev/api";
import { prisma } from "@/db/connection";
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
  FlowExecutionDto,
} from "./dto/flow-execution.dto";
import type {
  StepExecutionsRequestDto,
  StepExecutionsResponseDto,
  StepExecutionDto,
} from "./dto/step-execution.dto";

let temporalClient: Client | null = null;

/**
 * Get or create the Temporal client instance
 */
async function getTemporalClient(): Promise<Client> {
  if (!temporalClient) {
    try {
      // Use hardcoded values for now to match working test
      const host = "localhost:7233";
      const namespace = "default";

      const connection = await Connection.connect({
        address: host,
        tls: false,
      });

      temporalClient = new Client({
        connection,
        namespace: namespace,
      });
    } catch (error) {
      console.error("Failed to connect to Temporal:", error);
      throw error;
    }
  }

  return temporalClient;
}

export const workflowService = {
  async getWorkflowStatus(
    params: WorkflowStatusRequestDto,
  ): Promise<WorkflowStatusResponseDto> {
    const client = await getTemporalClient();
    const handle = client.workflow.getHandle(params.workflowId);

    const workflowStatus = await handle.query("get_workflow_status");

    return {
      workflowId: params.workflowId,
      status: workflowStatus as Record<string, any>,
    };
  },

  async executeWorkflow(
    request: WorkflowExecutionRequestDto,
  ): Promise<WorkflowExecutionResponseDto> {
    // Validate that blob_url is provided in variables
    if (!request.variables?.blob_url) {
      throw new Error("blob_url is required in variables");
    }

    const client = await getTemporalClient();

    // Clone the workflow JSON to avoid mutating the original
    const workflowJson = JSON.parse(JSON.stringify(request.workflowJson));

    // Inject setBlobUrl task at the beginning of the do array
    const setBlobUrlTask = {
      setBlobUrl: {
        set: {
          blob_url: request.variables.blob_url,
        },
      },
    };

    // Ensure do array exists and prepend the setBlobUrl task
    if (!workflowJson.do) {
      workflowJson.do = [];
    }
    workflowJson.do.unshift(setBlobUrlTask);

    // Create DSLInput structure matching Python expectations
    const dslInput = {
      workflow: workflowJson,
      variables: request.variables,
    };

    // Generate unique workflow ID
    const workflowId = crypto.randomUUID();

    // Start DSLWorkflow via Temporal
    const handle = await client.workflow.start("DSLWorkflow", {
      args: [dslInput],
      taskQueue: "local-task-queue",
      workflowId: workflowId,
    });

    return {
      workflowId: handle.workflowId,
      status: "SUBMITTED",
    };
  },

  async getFlowExecutions(
    params: FlowExecutionsRequestDto,
  ): Promise<FlowExecutionsResponseDto> {
    try {
      // Get flow executions by flowId
      const [flowExecutions, total] = await Promise.all([
        prisma.flowExecution.findMany({
          where: {
            flowId: params.flowId,
          },
          orderBy: {
            startedAt: 'desc',
          },
        }),
        prisma.flowExecution.count({
          where: {
            flowId: params.flowId,
          },
        }),
      ]);

      // Transform to DTOs
      const flowExecutionDtos: FlowExecutionDto[] = flowExecutions.map((execution) => ({
        id: execution.id,
        organizationId: execution.organizationId,
        flowId: execution.flowId,
        status: execution.status,
        input: execution.input,
        output: execution.output,
        error: execution.error,
        temporal_workflow_id: execution.temporal_workflow_id ?? undefined,
        temporal_run_id: execution.temporal_run_id ?? undefined,
        startedAt: execution.startedAt.toISOString(),
        completedAt: execution.completedAt?.toISOString(),
        createdAt: execution.createdAt.toISOString(),
        createdBy: execution.createdBy,
        updatedAt: execution.updatedAt?.toISOString(),
        updatedBy: execution.updatedBy ?? undefined,
      }));

      return {
        flowExecutions: flowExecutionDtos,
        total,
      };
    } catch (error) {
      throw APIError.internal("Failed to retrieve flow executions", error as Error);
    }
  },

  async getStepExecutions(
    params: StepExecutionsRequestDto,
  ): Promise<StepExecutionsResponseDto> {
    try {
      // First verify the flow execution exists
      const flowExecution = await prisma.flowExecution.findUnique({
        where: {
          id: params.flowExecutionId,
        },
      });

      if (!flowExecution) {
        throw APIError.notFound("Flow execution not found");
      }

      // Get step executions by flowExecutionId
      const [stepExecutions, total] = await Promise.all([
        prisma.stepExecution.findMany({
          where: {
            flowExecutionId: params.flowExecutionId,
          },
          orderBy: {
            startedAt: 'asc',
          },
        }),
        prisma.stepExecution.count({
          where: {
            flowExecutionId: params.flowExecutionId,
          },
        }),
      ]);

      // Transform to DTOs
      const stepExecutionDtos: StepExecutionDto[] = stepExecutions.map((execution) => ({
        id: execution.id,
        organizationId: execution.organizationId,
        flowExecutionId: execution.flowExecutionId,
        step_name: execution.step_name,
        step_type: execution.step_type,
        status: execution.status,
        input: execution.input,
        output: execution.output,
        error: execution.error,
        retry_count: execution.retry_count,
        startedAt: execution.startedAt.toISOString(),
        completedAt: execution.completedAt?.toISOString(),
        createdAt: execution.createdAt.toISOString(),
        updatedAt: execution.updatedAt?.toISOString(),
      }));

      return {
        stepExecutions: stepExecutionDtos,
        total,
      };
    } catch (error) {
      if (error instanceof APIError) {
        throw error;
      }
      throw APIError.internal("Failed to retrieve step executions", error as Error);
    }
  },
};
