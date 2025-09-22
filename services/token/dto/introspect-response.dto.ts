import type {
  Entity,
  organizationId,
} from "@roots-ai/platform-types/base-models";
import type { Subject } from "@roots-ai/platform-types/subject";
import type { Permission } from "@roots-ai/platform-types/permission";
import type { Project } from "@roots-ai/platform-types/project";

export interface IntrospectResponseDto {
  subjectType: Subject["type"];
  subjectId: Subject["id"];
  organizationId: organizationId;
  projectIds: Project["id"][];
  permissions: Permission["key"][];
  expires: Date;
  audience: Entity["scope"];
}
