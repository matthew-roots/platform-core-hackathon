import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Client, { Local } from '../../service-client';

const client = new Client(Local);

// Query Keys
export const triggerKeys = {
  all: ['triggers'] as const,
  lists: () => [...triggerKeys.all, 'list'] as const,
  list: (filters: string) => [...triggerKeys.lists(), { filters }] as const,
  details: () => [...triggerKeys.all, 'detail'] as const,
  detail: (id: string) => [...triggerKeys.details(), id] as const,
};

// API Functions
const triggerApi = {
  create: (data: Parameters<typeof client.trigger_service.createTriggerRule>[0]) =>
    client.trigger_service.createTriggerRule(data),

  list: (params?: Parameters<typeof client.trigger_service.listTriggerRules>[0]) =>
    client.trigger_service.listTriggerRules(params || {}),

  getById: (params: Parameters<typeof client.trigger_service.getTriggerRule>[0]) =>
    client.trigger_service.getTriggerRule(params),

  update: (params: Parameters<typeof client.trigger_service.updateTriggerRule>[0]) =>
    client.trigger_service.updateTriggerRule(params),

  delete: (params: Parameters<typeof client.trigger_service.deleteTriggerRule>[0]) =>
    client.trigger_service.deleteTriggerRule(params),
};

// Query Hooks
export const useTriggerRules = (params?: Parameters<typeof client.trigger_service.listTriggerRules>[0]) => {
  return useQuery({
    queryKey: triggerKeys.list(JSON.stringify(params)),
    queryFn: () => triggerApi.list(params),
  });
};

export const useTriggerRule = (id: string, enabled = true) => {
  return useQuery({
    queryKey: triggerKeys.detail(id),
    queryFn: () => triggerApi.getById({ id }),
    enabled: enabled && !!id,
  });
};

// Mutation Hooks
export const useCreateTriggerRule = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: triggerApi.create,
    onSuccess: () => {
      // Invalidate and refetch trigger lists
      queryClient.invalidateQueries({ queryKey: triggerKeys.lists() });
    },
  });
};

export const useUpdateTriggerRule = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: triggerApi.update,
    onSuccess: (data, variables) => {
      // Update the specific trigger in cache
      queryClient.setQueryData(triggerKeys.detail(variables.id), data);
      // Invalidate lists to ensure consistency
      queryClient.invalidateQueries({ queryKey: triggerKeys.lists() });
    },
  });
};

export const useDeleteTriggerRule = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: triggerApi.delete,
    onSuccess: (_, variables) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: triggerKeys.detail(variables.id) });
      // Invalidate lists
      queryClient.invalidateQueries({ queryKey: triggerKeys.lists() });
    },
  });
};
