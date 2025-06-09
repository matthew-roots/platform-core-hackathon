import { tenantId } from "@/_shared/base-models";
import type { Project } from "@/Tenant/models";

export interface ProjectResponseDto {
  id: Project["id"];
  tenantId: tenantId;
  name: Project["name"];
}
