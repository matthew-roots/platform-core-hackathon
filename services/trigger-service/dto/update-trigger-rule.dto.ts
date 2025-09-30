import { IsUUID } from "@/types/validations";

export interface UpdateTriggerRuleDto {
  organizationId?: string & IsUUID;
  configurationId?: string & IsUUID;
  eventSource?: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT";
  eventType?: string;
  enabled?: boolean;
  matchers?: UpdateTriggerRuleMatcherInput[];
}

export interface UpdateTriggerRuleMatcherInput {
  id?: string;
  field?: string;
  operator?: "EQUALS" | "CONTAINS" | "REGEX" | "STARTS_WITH" | "ENDS_WITH";
  value?: string;
  caseSensitive?: boolean;
}
