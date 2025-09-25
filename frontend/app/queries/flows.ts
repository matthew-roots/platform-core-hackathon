import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Client, { Local } from '../../service-client';

const client = new Client(Local);

// Query Keys
export const flowKeys = {
  all: ['flows'] as const,
  detail: (id: string) => [...flowKeys.all, 'detail', id] as const,
  run: (id: string, params: string) => [...flowKeys.all, 'run', id, { params }] as const,
  executions: (flowId: string) => [...flowKeys.all, 'executions', flowId] as const,
  stepExecutions: (flowExecutionId: string) => [...flowKeys.all, 'stepExecutions', flowExecutionId] as const,
};

// API Functions
const flowApi = {
  create: (data: Parameters<typeof client.flow.createFlow>[0]) =>
    client.flow.createFlow(data),

  getById: (params: Parameters<typeof client.flow.getFlowById>[0]) =>
    client.flow.getFlowById(params),

  run: (params: Parameters<typeof client.flow.runFlow>[0]) =>
    client.flow.runFlow(params),

  // Workflow execution queries - these query runtime executions
  getFlowExecutions: (params: Parameters<typeof client.workflow.getFlowExecutions>[0]) =>
    client.workflow.getFlowExecutions(params),

  getStepExecutions: (params: Parameters<typeof client.workflow.getStepExecutions>[0]) =>
    client.workflow.getStepExecutions(params),
};

// Query Hooks
export const useGetFlow = (flowId: string, enabled = true) => {
  return useQuery({
    queryKey: flowKeys.detail(flowId),
    queryFn: () => flowApi.getById({ flowId }),
    enabled: enabled && !!flowId,
  });
};

// Mutation Hooks
export const useCreateFlow = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: flowApi.create,
    onSuccess: (data) => {
      // Add the new flow to cache if it has an ID
      if (data && typeof data === 'object' && 'id' in data && data.id) {
        queryClient.setQueryData(flowKeys.detail(data.id as string), data);
      }
    },
  });
};

export const useRunFlow = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: flowApi.run,
    onSuccess: (data, variables) => {
      // Cache the run result
      const cacheKey = flowKeys.run(variables.id, JSON.stringify({
        configurationId: variables.configurationId,
        variables: variables.variables,
      }));
      queryClient.setQueryData(cacheKey, data);

      // Invalidate flow executions since a new execution was created
      queryClient.invalidateQueries({ queryKey: flowKeys.executions(variables.id) });
      queryClient.invalidateQueries({ queryKey: flowKeys.detail(variables.id) });
    },
  });
};

// Workflow Execution Query Hooks
// These query runtime execution data, not design-time flow data
export const useFlowExecutions = (flowId: string, enabled = true) => {
  return useQuery({
    queryKey: flowKeys.executions(flowId),
    queryFn: () => flowApi.getFlowExecutions({ flowId }),
    enabled: enabled && !!flowId,
  });
};

export const useStepExecutions = (flowExecutionId: string, enabled = true) => {
  return useQuery({
    queryKey: flowKeys.stepExecutions(flowExecutionId),
    queryFn: () => flowApi.getStepExecutions({ flowExecutionId }),
    enabled: enabled && !!flowExecutionId,
  });
};


