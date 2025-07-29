import { tenantId } from "@/types/base-models";
import type { Project } from "@/services/tenant/backend/models/models";

export interface ProjectResponseDto {
  id: Project["id"];
  tenantId: tenantId;
  name: Project["name"];
}
