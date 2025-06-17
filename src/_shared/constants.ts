export const PER_PAGE = 10;

export enum WorkItemStatus {
    QUEUED = 1,
    IN_PROGRESS = 2,
    AUTOMATED = 3,
    REQUIRES_REVIEW = 4,
    SYSTEM_EXCEPTION = 5,
    RETRYING = 6,
    MANUALLY_CLOSED = 7,
    DEFERRED = 8,
}

/**
 * Get the status name from status ID
 */
export function getWorkItemStatusName(statusId: number): string {
    switch (statusId) {
        case WorkItemStatus.QUEUED: return 'QUEUED';
        case WorkItemStatus.IN_PROGRESS: return 'IN_PROGRESS';
        case WorkItemStatus.AUTOMATED: return 'AUTOMATED';
        case WorkItemStatus.REQUIRES_REVIEW: return 'REQUIRES_REVIEW';
        case WorkItemStatus.SYSTEM_EXCEPTION: return 'SYSTEM_EXCEPTION';
        case WorkItemStatus.RETRYING: return 'RETRYING';
        case WorkItemStatus.MANUALLY_CLOSED: return 'MANUALLY_CLOSED';
        case WorkItemStatus.DEFERRED: return 'DEFERRED';
        default: return `UNKNOWN_${statusId}`;
    }
}
export const DEFAULT_JSON_HEADER = {
  "Content-Type": "application/json",
  "User-Agent": "Roots Platform",
} as const;

export const SUBSCRIPTION_KEY_HEADER_NAME = "Ocp-Apim-Subscription-Key";
