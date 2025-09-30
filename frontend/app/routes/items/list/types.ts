//TODO: Update this with solidified data model

export interface WorkItem {
  [key: string]: any;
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
