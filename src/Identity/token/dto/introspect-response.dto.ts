import { Entity, tenantId } from "@/_shared/base-models";
import { Subject } from "@/Identity/models";
import { Permission } from "@/Permissions/models";
import { Project } from "@/Tenant/models";

export interface IntrospectResponseDto {
  subjectType: Subject["type"];
  subjectId: Subject["id"];
  tenantId: tenantId;
  projectIds: Project["id"][];
  permissions: Permission["key"][];
  expires: Date;
  audience: Entity["scope"];
}
