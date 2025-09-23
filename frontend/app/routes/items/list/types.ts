//TODO: Update this with solidified data model

export interface WorkItem {
  [key: string]: any;
}

// Extended interface to maintain compatibility with existing mock data and display logic
export interface ExtendedWorkItem extends WorkItem {
  summary?: string;
  description?: string;
  itemId?: string;
  agentProcessingTime?: number;
  isComplete?: boolean;
  reviewer?: string;
}

export interface ItemsStats {
  requiresReview: number;
  inProgress: number;
  complete: number;
  timeSavedByAgent: number;
  inProgressChange?: number;
  completeChange?: number;
  timeSavedChange?: number;
}

export type FilterTab = "all" | "needs-attention" | "assigned-to-me";

export type ChangeType = "increase" | "decrease" | "neutral";
