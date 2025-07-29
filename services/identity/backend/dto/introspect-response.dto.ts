import { Entity, tenantId } from "@/types/base-models";
import { Subject } from "@/services/identity/backend/models/models";
import { Permission } from "@/services/permissions/backend/models/role.models";
import { Project } from "@/services/tenant/backend/models/models";

export interface IntrospectResponseDto {
  subjectType: Subject["type"];
  subjectId: Subject["id"];
  tenantId: tenantId;
  projectIds: Project["id"][];
  permissions: Permission["key"][];
  expires: Date;
  audience: Entity["scope"];
}
