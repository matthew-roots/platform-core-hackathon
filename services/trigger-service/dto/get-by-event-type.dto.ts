import { IsUUID } from "@/types/validations";

export interface GetByEventTypeDto {
  organizationId?: string & IsUUID;
  eventSource: "GRAPH_MESSAGE" | "STORAGE_SFTP" | "HTTP_DIRECT";
  eventType?: string;
}
