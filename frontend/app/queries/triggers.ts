import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient as client } from "api/client";

// ================================
// MANUAL TYPE DEFINITIONS
// ================================
// These types are manually defined to work around the Encore client generator
// issue where RequestType<typeof ...> resolves to 'any' instead of proper types

interface CreateTriggerRuleParams {
  name: string;
  description?: string;
  eventType: string;
  conditions?: Record<string, any>;
  actions?: Record<string, any>;
  isActive?: boolean;
  projectId: string;
}

interface ListTriggerRulesParams {
  projectId?: string;
  eventType?: string;
  isActive?: boolean;
  limit?: number;
  offset?: number;
}

interface UpdateTriggerRuleParams {
  id: string;
  name?: string;
  description?: string;
  eventType?: string;
  conditions?: Record<string, any>;
  actions?: Record<string, any>;
  isActive?: boolean;
}

interface DeleteTriggerRuleParams {
  id: string;
}

// ================================
// QUERY KEYS
// ================================
export const triggerKeys = {
  all: ["triggers"] as const,
  lists: () => [...triggerKeys.all, "list"] as const,
  list: (filters: string) => [...triggerKeys.lists(), { filters }] as const,
  details: () => [...triggerKeys.all, "detail"] as const,
  detail: (id: string) => [...triggerKeys.details(), id] as const,
};

// Query Hooks
export const useTriggerRules = (params?: ListTriggerRulesParams) => {
  return useQuery({
    queryKey: triggerKeys.list(JSON.stringify(params)),
    queryFn: () => client.trigger_service.listTriggerRules(params),
  });
};

export const useTriggerRule = (id: string, enabled = true) => {
  return useQuery({
    queryKey: triggerKeys.detail(id),
    queryFn: () => client.trigger_service.getTriggerRule({ id }),
    enabled: enabled && !!id,
  });
};

// Mutation Hooks
export const useCreateTriggerRule = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: client.trigger_service.createTriggerRule,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: triggerKeys.lists() });
    },
  });
};

export const useUpdateTriggerRule = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: client.trigger_service.updateTriggerRule,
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
    mutationFn: client.trigger_service.deleteTriggerRule,
    onSuccess: (_, variables) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: triggerKeys.detail(variables.id) });
      // Invalidate lists
      queryClient.invalidateQueries({ queryKey: triggerKeys.lists() });
    },
  });
};
