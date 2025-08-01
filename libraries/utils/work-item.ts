import { WorkItemStatus } from "@roots-ai/platform-types/work-item-status";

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
