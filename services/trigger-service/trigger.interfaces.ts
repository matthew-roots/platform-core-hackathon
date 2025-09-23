import { organizationId } from "@roots-ai/platform-types/base-models";
import {
  List,
  StandardServiceWithOrganizationId,
} from "@/types/service-interfaces";
import { ListTriggerRulesDto } from "./dto/list-trigger-rules.dto";

export interface TriggerService<T>
  extends StandardServiceWithOrganizationId<T> {
  findMany(
    organizationId: organizationId,
    options: ListTriggerRulesDto,
  ): Promise<List<T>>;
  findByEventType(
    organizationId: organizationId,
    eventSource: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT",
    eventType?: string,
  ): Promise<T[]>;
  toggleStatus(
    organizationId: organizationId,
    id: string,
    enabled: boolean,
  ): Promise<T | null>;
}
