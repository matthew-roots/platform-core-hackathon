import { IsUUID } from "@/types/validations";

export interface CreateTriggerRuleDto {
  workflowId: string & IsUUID;
  eventSource: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT";
  eventType?: string;
  enabled?: boolean;
  matchers: TriggerRuleMatcherInput[];
}

export interface TriggerRuleMatcherInput {
  field: string;
  operator: "EQUALS" | "CONTAINS" | "REGEX" | "STARTS_WITH" | "ENDS_WITH";
  value: string;
  caseSensitive?: boolean;
}