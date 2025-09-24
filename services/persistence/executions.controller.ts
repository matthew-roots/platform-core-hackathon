import { api } from "encore.dev/api";
import { APIError } from "encore.dev/api";
import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { prisma } from "@/db/connection";
import { IsUUID } from "../types/validations";
import type { SingleResponse, PaginatedListResponse } from "../../types/responses";

// Request/Response Interfaces
interface GetWorkflowExecutionsParams {
  workflowId: string & IsUUID;
  page?: Query<number & Min<1> & Max<100>>;
  limit?: Query<number & Min<1> & Max<250>>;
  status?: Query<string>;
  startDate?: Query<string>;
  endDate?: Query<string>;
  include?: Query<string>;
}

interface GetExecutionParams {
  id: string & IsUUID;
  include?: Query<string>;
}

interface GetStepExecutionsParams {
  stepId: string & IsUUID;
  page?: Query<number & Min<1> & Max<100>>;
  limit?: Query<number & Min<1> & Max<250>>;
  status?: Query<string>;
}

interface GetExecutionTimelineParams {
  id: string & IsUUID;
}

// Response Types
interface FlowExecutionResponse {
  id: string;
  workflowId: string;
  projectId: string;
  status: string;
  startTime: Date;
  endTime?: Date;
  duration?: number;
  metadata: Record<string, any>;
  error?: string;
  stepExecutions?: StepExecutionResponse[];
  items?: ItemSummary[];
  summary?: ExecutionSummary;
}

interface StepExecutionResponse {
  id: string;
  flowExecutionId: string;
  stepId: string;
  stepName: string;
  status: string;
  startTime: Date;
  endTime?: Date;
  duration?: number;
  input: Record<string, any>;
  output?: Record<string, any>;
  error?: string;
  metadata: Record<string, any>;
  retryCount: number;
  maxRetries: number;
}

interface ItemSummary {
  id: string;
  type: string;
  status: string;
  createdAt: Date;
}

interface ExecutionSummary {
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
  pendingSteps: number;
  totalItems: number;
  itemsByStatus: Record<string, number>;
  averageStepDuration: number;
  estimatedCompletion?: Date;
}

interface TimelineEvent {
  id: string;
  timestamp: Date;
  type: 'execution_started' | 'execution_completed' | 'execution_failed' | 'step_started' | 'step_completed' | 'step_failed' | 'item_created' | 'item_updated';
  title: string;
  description: string;
  entityId: string;
  entityType: 'execution' | 'step' | 'item';
  metadata: Record<string, any>;
}

interface ExecutionTimelineResponse {
  executionId: string;
  events: TimelineEvent[];
  summary: {
    totalEvents: number;
    startTime: Date;
    endTime?: Date;
    duration?: number;
  };
}

// Helper functions
function parseIncludes(includeParam?: string): Record<string, boolean | object> {
  if (!includeParam) return {};
  
  const includes: Record<string, boolean | object> = {};
  const parts = includeParam.split(',');
  
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed === 'steps' || trimmed === 'stepExecutions') {
      includes.stepExecutions = {
        orderBy: { startTime: 'asc' },
      };
    } else if (trimmed === 'items') {
      includes.items = {
        select: {
          id: true,
          type: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      };
    } else if (trimmed === 'summary') {
      // Summary will be calculated separately
    } else if (trimmed === 'all') {
      includes.stepExecutions = { orderBy: { startTime: 'asc' } };
      includes.items = {
        select: { id: true, type: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      };
    }
  }
  
  return includes;
}

function calculateExecutionSummary(execution: any): ExecutionSummary {
  const stepExecutions = execution.stepExecutions || [];
  const items = execution.items || [];

  const completedSteps = stepExecutions.filter((s: any) => s.status === 'completed').length;
  const failedSteps = stepExecutions.filter((s: any) => s.status === 'failed').length;
  const pendingSteps = stepExecutions.filter((s: any) => ['pending', 'running'].includes(s.status)).length;

  const itemsByStatus = items.reduce((acc: Record<string, number>, item: any) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});

  const completedStepDurations = stepExecutions
    .filter((s: any) => s.status === 'completed' && s.duration)
    .map((s: any) => s.duration);
  
  const averageStepDuration = completedStepDurations.length > 0
    ? completedStepDurations.reduce((sum: number, duration: number) => sum + duration, 0) / completedStepDurations.length
    : 0;

  return {
    totalSteps: stepExecutions.length,
    completedSteps,
    failedSteps,
    pendingSteps,
    totalItems: items.length,
    itemsByStatus,
    averageStepDuration,
  };
}

export class ExecutionsController {
  /**
   * Get workflow execution history
   */
  static async getWorkflowExecutions({
    workflowId,
    page = 1,
    limit = 50,
    status,
    startDate,
    endDate,
    include,
  }: GetWorkflowExecutionsParams): Promise<ListResponse<FlowExecutionResponse>> {
    try {
      const skip = (page - 1) * limit;
      const includes = parseIncludes(include);

      // Build where clause
      const where: any = { workflowId };
      
      if (status) where.status = status;
      if (startDate || endDate) {
        where.startTime = {};
        if (startDate) where.startTime.gte = new Date(startDate);
        if (endDate) where.startTime.lte = new Date(endDate);
      }

      const [executions, total] = await Promise.all([
        prisma.flowExecution.findMany({
          where,
          include: includes,
          skip,
          take: limit,
          orderBy: { startTime: 'desc' },
        }),
        prisma.flowExecution.count({ where }),
      ]);

      // Add summaries if requested
      const responseData = await Promise.all(
        executions.map(async (execution) => {
          const response: FlowExecutionResponse = {
            ...execution,
            duration: execution.endTime
              ? execution.endTime.getTime() - execution.startTime.getTime()
              : undefined,
          };

          if (include?.includes('summary')) {
            response.summary = calculateExecutionSummary(execution);
          }

          return response;
        })
      );

      return {
        success: true,
        data: responseData,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      throw APIError.internal(`Failed to retrieve workflow executions: ${error}`);
    }
  }

  /**
   * Get single execution with full details
   */
  static async getExecution({
    id,
    include,
  }: GetExecutionParams): Promise<SingleResponse<FlowExecutionResponse>> {
    try {
      const includes = parseIncludes(include);

      const execution = await prisma.flowExecution.findUnique({
        where: { id },
        include: includes,
      });

      if (!execution) {
        throw APIError.notFound(`Execution with ID ${id} not found`);
      }

      const response: FlowExecutionResponse = {
        ...execution,
        duration: execution.endTime
          ? execution.endTime.getTime() - execution.startTime.getTime()
          : undefined,
      };

      // Add summary if requested or if including all
      if (include?.includes('summary') || include?.includes('all')) {
        response.summary = calculateExecutionSummary(execution);
      }

      return {
        success: true,
        data: response,
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to retrieve execution: ${error}`);
    }
  }

  /**
   * Get step executions
   */
  static async getStepExecutions({
    stepId,
    page = 1,
    limit = 50,
    status,
  }: GetStepExecutionsParams): Promise<ListResponse<StepExecutionResponse>> {
    try {
      const skip = (page - 1) * limit;

      const where: any = { stepId };
      if (status) where.status = status;

      const [stepExecutions, total] = await Promise.all([
        prisma.stepExecution.findMany({
          where,
          skip,
          take: limit,
          orderBy: { startTime: 'desc' },
        }),
        prisma.stepExecution.count({ where }),
      ]);

      const responseData = stepExecutions.map((stepExecution) => ({
        ...stepExecution,
        duration: stepExecution.endTime
          ? stepExecution.endTime.getTime() - stepExecution.startTime.getTime()
          : undefined,
      }));

      return {
        success: true,
        data: responseData,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      throw APIError.internal(`Failed to retrieve step executions: ${error}`);
    }
  }

  /**
   * Get execution timeline
   */
  static async getExecutionTimeline({
    id,
  }: GetExecutionTimelineParams): Promise<SingleResponse<ExecutionTimelineResponse>> {
    try {
      const execution = await prisma.flowExecution.findUnique({
        where: { id },
        include: {
          stepExecutions: {
            orderBy: { startTime: 'asc' },
          },
          items: {
            select: {
              id: true,
              type: true,
              status: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!execution) {
        throw APIError.notFound(`Execution with ID ${id} not found`);
      }

      const events: TimelineEvent[] = [];

      // Add execution events
      events.push({
        id: `exec-start-${execution.id}`,
        timestamp: execution.startTime,
        type: 'execution_started',
        title: 'Execution Started',
        description: `Workflow execution started`,
        entityId: execution.id,
        entityType: 'execution',
        metadata: { workflowId: execution.workflowId },
      });

      if (execution.endTime) {
        events.push({
          id: `exec-end-${execution.id}`,
          timestamp: execution.endTime,
          type: execution.status === 'completed' ? 'execution_completed' : 'execution_failed',
          title: execution.status === 'completed' ? 'Execution Completed' : 'Execution Failed',
          description: `Workflow execution ${execution.status}`,
          entityId: execution.id,
          entityType: 'execution',
          metadata: { 
            status: execution.status,
            duration: execution.endTime.getTime() - execution.startTime.getTime(),
            error: execution.error,
          },
        });
      }

      // Add step execution events
      for (const stepExecution of execution.stepExecutions || []) {
        events.push({
          id: `step-start-${stepExecution.id}`,
          timestamp: stepExecution.startTime,
          type: 'step_started',
          title: `Step Started: ${stepExecution.stepName}`,
          description: `Step ${stepExecution.stepName} started`,
          entityId: stepExecution.id,
          entityType: 'step',
          metadata: { stepId: stepExecution.stepId, stepName: stepExecution.stepName },
        });

        if (stepExecution.endTime) {
          events.push({
            id: `step-end-${stepExecution.id}`,
            timestamp: stepExecution.endTime,
            type: stepExecution.status === 'completed' ? 'step_completed' : 'step_failed',
            title: `Step ${stepExecution.status === 'completed' ? 'Completed' : 'Failed'}: ${stepExecution.stepName}`,
            description: `Step ${stepExecution.stepName} ${stepExecution.status}`,
            entityId: stepExecution.id,
            entityType: 'step',
            metadata: {
              stepId: stepExecution.stepId,
              stepName: stepExecution.stepName,
              status: stepExecution.status,
              duration: stepExecution.endTime.getTime() - stepExecution.startTime.getTime(),
              error: stepExecution.error,
            },
          });
        }
      }

      // Add item events
      for (const item of execution.items || []) {
        events.push({
          id: `item-created-${item.id}`,
          timestamp: item.createdAt,
          type: 'item_created',
          title: `Item Created: ${item.type}`,
          description: `New ${item.type} item created`,
          entityId: item.id,
          entityType: 'item',
          metadata: { type: item.type, status: item.status },
        });

        if (item.updatedAt.getTime() !== item.createdAt.getTime()) {
          events.push({
            id: `item-updated-${item.id}`,
            timestamp: item.updatedAt,
            type: 'item_updated',
            title: `Item Updated: ${item.type}`,
            description: `${item.type} item updated`,
            entityId: item.id,
            entityType: 'item',
            metadata: { type: item.type, status: item.status },
          });
        }
      }

      // Sort events by timestamp
      events.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

      const response: ExecutionTimelineResponse = {
        executionId: id,
        events,
        summary: {
          totalEvents: events.length,
          startTime: execution.startTime,
          endTime: execution.endTime,
          duration: execution.endTime
            ? execution.endTime.getTime() - execution.startTime.getTime()
            : undefined,
        },
      };

      return {
        success: true,
        data: response,
      };
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw APIError.internal(`Failed to retrieve execution timeline: ${error}`);
    }
  }
}

// API Routes
export const getWorkflowExecutions = api<
  GetWorkflowExecutionsParams,
  PaginatedListResponse<FlowExecutionResponse>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/workflows/:workflowId/executions",
    tags: ["Executions"],
  },
  ExecutionsController.getWorkflowExecutions
);

export const getExecution = api<
  GetExecutionParams,
  SingleResponse<FlowExecutionResponse>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/executions/:id",
    tags: ["Executions"],
  },
  ExecutionsController.getExecution
);

export const getStepExecutions = api<
  GetStepExecutionsParams,
  PaginatedListResponse<StepExecutionResponse>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/steps/:stepId/executions",
    tags: ["Executions"],
  },
  ExecutionsController.getStepExecutions
);

export const getExecutionTimeline = api<
  GetExecutionTimelineParams,
  SingleResponse<ExecutionTimelineResponse>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api/executions/:id/timeline",
    tags: ["Executions"],
  },
  ExecutionsController.getExecutionTimeline
);