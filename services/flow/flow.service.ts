import { prisma } from "@/db/connection";
import type { CreateFlowDto } from "./dto/create-flow.dto";
import type { FlowResponseDto } from "./dto/flow-response.dto";
import type { RunFlowBodyDto } from "./dto/run-flow.dto";
import { APIError, ErrCode } from "encore.dev/api";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import { getTemporalClient } from "@/schedule/temporal/client";
import { secret } from "encore.dev/config";
import log from "encore.dev/log";

// Import the DSL workflow type from secrets
const DSLWorkflowType = secret("DSLWorkflowType");

export const flowService = {
  async create(data: CreateFlowDto): Promise<FlowResponseDto> {
    const flow = await prisma.flow.create({
      data: {
        name: data.name,
        description: data.description,
        category: data.category,
        configuration: data.configuration,
        createdBy: "system",
      },
    });

    return {
      id: flow.id,
      name: flow.name,
      description: flow.description ?? undefined,
      category: flow.category ?? undefined,
      configuration: flow.configuration ?? undefined,
      isActive: flow.isActive,
      createdBy: flow.createdBy,
      createdAt: flow.createdAt,
    };
  },

  async getById(id: string): Promise<FlowResponseDto> {
    const flow = await prisma.flow.findUnique({
      where: { id },
    });

    if (!flow) {
      throw new APIError(ErrCode.NotFound, `Flow with id ${id} not found`);
    }

    return {
      id: flow.id,
      name: flow.name,
      description: flow.description ?? undefined,
      category: flow.category ?? undefined,
      configuration: flow.configuration ?? undefined,
      isActive: flow.isActive,
      createdBy: flow.createdBy,
      createdAt: flow.createdAt,
    };
  },

  async runFlow(
    flowId: string,
    { configurationId, variables = {} }: RunFlowBodyDto,
  ): Promise<string> {
    log.info("Starting flow execution", { flowId, configurationId });

    // First, get the flow to ensure it exists
    const flow = await prisma.flow.findUnique({
      where: { id: flowId },
    });

    if (!flow) {
      throw new APIError(ErrCode.NotFound, `Flow with id ${flowId} not found`);
    }

    // Get flow configuration as workflow JSON
    const workflowJson = flow.configuration;
    if (!workflowJson) {
      throw new APIError(
        ErrCode.InvalidArgument,
        `Flow ${flowId} has no configuration defined`,
      );
    }

    try {
      // Get organization ID from auth context
      const authData = getAuthDataOrThrow();

      // Generate unique workflow ID
      const workflowId = crypto.randomUUID();

      // Get Temporal client (reuse from schedule service)
      const client = await getTemporalClient();

      // Start DSL workflow via Temporal using configured workflow type
      // Pass variables and configurationId separately - let EncoreRunWorkflow handle merging
      const handle = await client.workflow.start(DSLWorkflowType(), {
        args: [{
          flow_id: flowId,
          configuration_id: configurationId,
          organization_id: authData.organizationId,
          variables: variables // Pass request variables only
        }],
        taskQueue: "local-task-queue", // TODO: Make this configurable
        workflowId: workflowId,
      });

      log.info("Flow execution started successfully via Temporal", {
        flowId,
        workflowId: handle.workflowId,
        configurationId,
        requestVariables: variables,
      });

      return handle.workflowId;
    } catch (error) {
      log.error("Failed to start workflow execution", {
        flowId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw new APIError(
        ErrCode.Internal,
        `Failed to start workflow execution: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  },
};
