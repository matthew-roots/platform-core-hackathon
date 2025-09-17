import { tenantId } from "@roots-ai/platform-types/base-models";
import { List, StandardServiceWithTenantId } from "@/types/service-interfaces";
import { ListTriggerRulesDto } from "./dto/list-trigger-rules.dto";

export interface TriggerService<T> extends StandardServiceWithTenantId<T> {
  findMany(tenantId: tenantId, options: ListTriggerRulesDto): Promise<List<T>>;
  findByEventType(tenantId: tenantId, eventSource: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT", eventType?: string): Promise<T[]>;
  toggleStatus(tenantId: tenantId, id: string, enabled: boolean): Promise<T | null>;
}