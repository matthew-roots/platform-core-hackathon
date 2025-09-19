import type { organizationId } from "@roots-ai/platform-types/base-models";
import type { Project } from "@roots-ai/platform-types/project";

export interface ProjectResponseDto {
  id: Project["id"];
  organizationId: organizationId;
  name: Project["name"];
}
