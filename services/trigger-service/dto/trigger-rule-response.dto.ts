export interface TriggerRuleResponseDto {
  id: string;
  organizationId: string;
  workflowId: string;
  configurationId?: string;
  eventSource: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT";
  eventType?: string;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
  matchers: TriggerRuleMatcherResponseDto[];
}

export interface TriggerRuleMatcherResponseDto {
  id: string;
  field: string;
  operator: "EQUALS" | "CONTAINS" | "REGEX" | "STARTS_WITH" | "ENDS_WITH";
  value: string;
  caseSensitive: boolean;
}
