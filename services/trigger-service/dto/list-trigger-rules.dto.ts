import { IsUUID } from "@/types/validations";

export interface ListTriggerRulesDto {
  organizationId?: string & IsUUID;
  page?: number;
  workflowId?: string;
  eventSource?: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT";
  enabled?: boolean;
}
