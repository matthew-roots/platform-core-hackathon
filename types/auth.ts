import { Entity, organizationId } from "./base-models";
import type { Permission } from "./permission";
import type { Project } from "./project";
import type { Subject } from "./subject";

export interface AuthData {
  userID: Subject["id"];
  userType: Subject["type"];
  organizationId: organizationId;
  projectIds: Project["id"][];
  permissions: Permission["key"][];
}

export interface TokenAuthData extends AuthData {
  expires: Date;
  audience: Entity["scope"];
}
