import {
  useQuery,
  useMutation,
  useQueryClient,
  type UseQueryOptions,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { apiClient as client } from "../../service-client/client";
import { ItemResponseDto } from "~backend/work-item/application/dtos/item.dto";

// Type definitions coming from BE - for now. TODO: Investigate why Encore client isn't resolving types properly.
interface SingleResponse<T> {
  data: T;
}

interface PaginatedListResponse<T> {
  data: T[];
  links: Record<string, any>;
  meta: Record<string, any>;
}

// ItemStatus enum matching backend
export type ItemStatus =
  | "QUEUED"
  | "IN_PROGRESS"
  | "DEFERRED"
  | "REVIEW"
  | "COMPLETE"
  | "CLOSED"
  | "FAILED";

export interface UpdateItemParams {
  id: string;
  projectId: string;
  status?: ItemStatus;
  metadata?: Record<string, any>;
  priority?: number;
  assignedTo?: string;
}

export const itemKeys = {
  all: ["items"] as const,
  list: (projectId: string) => [...itemKeys.all, "list", projectId] as const,
  detail: (id: string, projectId: string) =>
    [...itemKeys.all, "detail", projectId, id] as const,
};

export const getItemByIdQuery = (params: {
  id: string;
  projectId: string;
}) => ({
  queryKey: itemKeys.detail(params.id, params.projectId),
  queryFn: (): Promise<SingleResponse<ItemResponseDto>> =>
    client.work_item.getItemById(params),
});

export function useGetItemById(
  params: { id: string; projectId: string },
  options?: Omit<
    UseQueryOptions<SingleResponse<ItemResponseDto>>,
    "queryKey" | "queryFn"
  >,
) {
  return useQuery({
    ...getItemByIdQuery(params),
    enabled: !!params.id && !!params.projectId,
    ...options,
  });
}

export const useListItemsByProjectId = (
  projectId: string,
  options?: Omit<
    UseQueryOptions<PaginatedListResponse<ItemResponseDto>, Error>,
    "queryKey" | "queryFn"
  >,
) => {
  return useQuery({
    queryKey: ["items", "project", projectId],
    queryFn: async () => {
      return await client.work_item.getItemsByProjectId({ projectId });
    },
    enabled: !!projectId,
    ...options,
  });
};

export const useUpdateItem = (
  options?: Omit<
    UseMutationOptions<
      SingleResponse<ItemResponseDto>,
      Error,
      UpdateItemParams
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      params: UpdateItemParams,
    ): Promise<SingleResponse<ItemResponseDto>> => {
      return await client.work_item.updateItem(params);
    },
    onSuccess: (data, variables) => {
      console.log("🔄 Mutation successful, invalidating caches...", {
        itemId: variables.id,
        projectId: variables.projectId,
        newStatus: variables.status,
      });

      // Invalidate and refetch the item detail query
      const detailQueryKey = itemKeys.detail(variables.id, variables.projectId);
      queryClient.invalidateQueries({
        queryKey: detailQueryKey,
      });

      // Invalidate and refetch the items list query
      const listQueryKey = ["items", "project", variables.projectId];
      queryClient.invalidateQueries({
        queryKey: listQueryKey,
      });

      // Optionally update the cache directly for immediate UI updates
      queryClient.setQueryData(
        itemKeys.detail(variables.id, variables.projectId),
        data,
      );
    },
    ...options,
  });
};
