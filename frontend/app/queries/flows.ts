import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient as client } from "api/client";

// ================================
// MANUAL TYPE DEFINITIONS
// ================================
// These types are manually defined to work around the Encore client generator
// issue where RequestType<typeof ...> resolves to 'any' instead of proper types

interface CreateFlowParams {
  name: string;
  description?: string;
  workflowDefinition?: string;
  projectId: string;
}

interface RunFlowParams {
  id: string;
  configurationId?: string;
  variables?: Record<string, any>;
}

interface GetFlowExecutionsParams {
  flowId: string;
  limit?: number;
  offset?: number;
}

interface GetStepExecutionsParams {
  flowExecutionId: string;
  limit?: number;
  offset?: number;
}

interface ExecuteWorkflowParams {
  workflowJSON: Record<string, any>;
  variables?: Record<string, any>;
}

// ================================
// QUERY KEYS
// ================================
export const flowKeys = {
  all: ["flows"] as const,
  detail: (id: string) => [...flowKeys.all, "detail", id] as const,
  run: (id: string, params: string) =>
    [...flowKeys.all, "run", id, { params }] as const,
  executions: (flowId: string) =>
    [...flowKeys.all, "executions", flowId] as const,
  stepExecutions: (flowExecutionId: string) =>
    [...flowKeys.all, "stepExecutions", flowExecutionId] as const,
};

// Query Hooks
export const useGetFlow = (flowId: string, enabled = true) => {
  return useQuery({
    queryKey: flowKeys.detail(flowId),
    queryFn: () => client.flow.getFlowById({ flowId }),
    enabled: enabled && !!flowId,
  });
};

// Mutation Hooks
export const useCreateFlow = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: client.flow.createFlow,
    onSuccess: (data) => {
      // Add the new flow to cache if it has an ID
      if (data && typeof data === "object" && "id" in data && data.id) {
        queryClient.setQueryData(flowKeys.detail(data.id as string), data);
      }
    },
  });
};

export const useRunFlow = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: client.flow.runFlow,
    onSuccess: (data, variables) => {
      // Cache the run result
      const cacheKey = flowKeys.run(
        variables.id,
        JSON.stringify({
          configurationId: variables.configurationId,
          variables: variables.variables,
        }),
      );
      queryClient.setQueryData(cacheKey, data);

      // Invalidate flow executions since a new execution was created
      queryClient.invalidateQueries({
        queryKey: flowKeys.executions(variables.id),
      });
      queryClient.invalidateQueries({
        queryKey: flowKeys.detail(variables.id),
      });
    },
  });
};

// Workflow Execution Query Hooks
// These query runtime execution data, not design-time flow data

export const useExecuteWorkflow = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: ExecuteWorkflowParams) =>
      client.workflow.executeWorkflow({
        workflowJSON: params.workflowJSON,
        variables: params.variables || {},
      }),
    onSuccess: (data) => {
      // Optionally invalidate related queries or cache the result
      // Since this is for unsaved flows, we might not have specific cache keys to invalidate
      console.log("Workflow execution completed:", data);
    },
  });
};

export const useFlowExecutions = (flowId: string, enabled = true) => {
  return useQuery({
    queryKey: flowKeys.executions(flowId),
    queryFn: () => client.workflow.getFlowExecutions({ flowId }),
    enabled: enabled && !!flowId,
  });
};

export const useStepExecutions = (flowExecutionId: string, enabled = true) => {
  return useQuery({
    queryKey: flowKeys.stepExecutions(flowExecutionId),
    queryFn: () => client.workflow.getStepExecutions({ flowExecutionId }),
    enabled: enabled && !!flowExecutionId,
  });
};
