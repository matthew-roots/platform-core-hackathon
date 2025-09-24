import { useState } from "react";
import type { FilterTab } from "./types";

export const useItemsFiltering = () => {
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");

  return {
    activeFilter,
    setActiveFilter,
  };
};

import { useListItemsByProjectId } from "../../../queries/items";
import type { ExtendedWorkItem, ItemsStats } from "./types";

// Mock project ID - in real app this would come from auth/route context
const MOCK_PROJECT_ID = "00000000-4576-445e-baa7-3b08c24b8fc1";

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
  const { data: items = [], isLoading, error } = useListItemsByProjectId({
    projectId: MOCK_PROJECT_ID
  });

  const filteredItems: ExtendedWorkItem[] = items as ExtendedWorkItem[];
  const stats = mockStats;

  return {
    items: filteredItems,
    stats,
    isLoading,
    error,
  };
};
