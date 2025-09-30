import { useState } from "react";
import type { FilterTab } from "./types";
import { useListItemsByProjectId } from "../../../queries/items";
import type { WorkItem, ItemsStats } from "./types";

export const useItemsFiltering = () => {
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");

  return {
    activeFilter,
    setActiveFilter,
  };
};

const projectId = import.meta.env.VITE_DEFAULT_PROJECT_ID;

// Mock data matching the Figma design exactly
const mockStats: ItemsStats = {
  requiresReview: 25,
  inProgress: 4,
  complete: 16,
  timeSavedByAgent: 30,
  inProgressChange: 12,
  completeChange: -2,
  timeSavedChange: -2,
};

export const useItemsData = () => {
  const { data, isLoading, error } = useListItemsByProjectId(projectId);

  const items: WorkItem[] = data?.data || [];
  const stats = mockStats;

  console.log("📊 useItemsData hook:", {
    hasData: !!data,
    isLoading,
    error,
    itemsCount: items.length,
    firstItemStatus: items[0]?.status,
    projectId,
    // Log all item statuses to see if updates are reflected
    allStatuses: items.map(item => ({ id: item.id, status: item.status })),
    timestamp: new Date().toISOString(),
  });

  return {
    items: items,
    stats,
    isLoading,
    error,
  };
};
