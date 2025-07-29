import { WorkItemStatus } from "@/services/work-item/backend/domain/constants/work-item-status.enum";

/**
 * Get the status name from status ID
 */
export function getWorkItemStatusName(statusId: number): string {
  return (
    Object.keys(WorkItemStatus).find(
      (key) => WorkItemStatus[key as keyof typeof WorkItemStatus] === statusId,
    ) ?? `UNKNOWN_${statusId}`
  );
}
