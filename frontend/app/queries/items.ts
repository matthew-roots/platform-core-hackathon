import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { apiClient as client } from "service-client/client";

export const itemKeys = {
  all: ["items"] as const,
  list: (projectId: string) => [...itemKeys.all, "list", projectId] as const,
  detail: (id: string, projectId: string) =>
    [...itemKeys.all, "detail", projectId, id] as const,
};

// ================================
// QUERY HOOKS
// ================================

export function useGetItemById(
  params: { id: string; projectId: string },
  options?: Omit<UseQueryOptions, "queryKey" | "queryFn">,
) {
  return useQuery({
    queryKey: itemKeys.detail(params.id, params.projectId),
    queryFn: () => client.work_item.getItemById(params),
    enabled: !!params.id && !!params.projectId,
    ...options,
  });
}

/**
 * Hook to fetch all work items for a specific project
 */
export function useListItemsByProjectId(
  params: { projectId: string },
  options?: Omit<UseQueryOptions, "queryKey" | "queryFn">,
) {
  return useQuery({
    queryKey: itemKeys.list(params.projectId),
    queryFn: () => client.work_item.getItemsByProjectId(params),
    enabled: !!params.projectId,
    ...options,
  });
}
