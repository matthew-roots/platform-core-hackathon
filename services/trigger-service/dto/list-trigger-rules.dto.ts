export interface ListTriggerRulesDto {
  page?: number;
  workflowId?: string;
  eventSource?: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT";
  enabled?: boolean;
}