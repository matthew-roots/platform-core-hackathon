import { Header } from "encore.dev/api";
import { MatchesRegexp } from "encore.dev/validate";
import { BaseModel, Entity, Scope, tenantId } from "@/types/base-models";
import { IsUUID } from "@/types/validations";
import type {
  Permission,
  Role,
} from "@/services/permissions/backend/models/role.models";
import { Project } from "@/services/tenant/backend/models/models";

export interface ApiKey extends BaseModel {
  apiKeyPrefix: string;
  apiKeyHash: string;
  tenantId: tenantId;
  projectIds: Project["id"][];
  permissions?: Partial<Permission>[];
  roles?: Partial<Role>[];
  expiresAt: Date | null;
  isExpired?: boolean;
}

export interface AuthData {
  userID: Subject["id"];
  userType: Subject["type"];
  tenantId: tenantId;
  projectIds: Project["id"][];
  permissions: Permission["key"][];
}

export interface TokenAuthData extends AuthData {
  expires: Date;
  audience: Entity["scope"];
}

export interface AuthParams {
  authorization?: Header<"Authorization"> & MatchesRegexp<"^Bearer .+$">;
  apiKey?: Header<"X-API-Key">;
}

export interface IdentityProvider extends BaseModel {
  name: string;
  domainHint: string;
  hostnames: string[];
}

export const UserStatuses = {
  INVITED: "INVITED",
  ACTIVE: "ACTIVE",
  DEACTIVATED: "DEACTIVATED",
} as const;
export type UserStatus = (typeof UserStatuses)[keyof typeof UserStatuses];

export interface User extends BaseModel {
  firstName: string | null;
  lastName: string | null;
  email: string;
  status: UserStatus;
  activatedAt?: Date | null;
  // emails?: UserEmail[];
  identities?: UserIdentity[];
  permissions?: UserTenantPermission[];
  roles?: UserTenantRole[];
  tenants?: UserTenant[];
}

// export interface UserEmail extends BaseModel {
//   userId: string;
//   email: string;
// }

export interface UserIdentity extends BaseModel {
  userId: string;
  emailId: string;
  identityProviderId: string;
  identityProviderUserId: string;
  deletedAt: Date | null;
  deletedBy: string | null;
}

export interface UserTenant {
  userId: string;
  tenantId: string;
  projectIds: string[];
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date | null;
  updatedBy?: string | null;
  deletedAt?: Date | null;
  deletedBy?: string | null;
}

export interface UserTenantPermission {
  userId: string;
  tenantId: string;
  permissionId: string;
  createdAt: Date;
  createdBy: string;
}

export interface UserTenantRole {
  userId: string;
  tenantId: string;
  roleId: string;
  createdAt: Date;
  createdBy: string;
}

export enum SubjectType {
  User = "user",
  ApiKey = "apikey",
}

export interface Subject {
  type: SubjectType;
  id: string & IsUUID;
}

export interface Token {
  // TODO: this shouldn't be a union, but rather reflect environment and name of service issuing the token
  iss:
    | "https://platform.rootsautomation.com"
    | "https://development-platform.rootsautomation.net/"
    | "https://staging-platform.rootsautomation.net/";
  sub: `${Subject["type"]}:${Subject["id"]}`;
  aud: Entity["scope"];
  tid: tenantId;
  pids: Project["id"][];
  scp: Permission["key"][];
  iat: number;
  exp: number;
}
