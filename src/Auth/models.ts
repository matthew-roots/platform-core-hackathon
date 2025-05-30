import { Header } from "encore.dev/api";
import {
  BaseModel,
  Entity,
  Scope,
  tenantId,
  TenantBaseModel,
} from "@/_shared/base-models";
import { IsUUID } from "@/_shared/validations";
import { Project } from "@/Tenant/models";
import { UserModel } from "@/Auth/db/client/models";

export interface ApiKey extends BaseModel {
  apiKeyPrefix: string;
  apiKeyHash: string;
  tenantId: tenantId;
  projectIds: Project["id"][];
  permissions?: Permission[];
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

export interface AuthParams {
  authorization?: Header<"Authorization">;
  apiKey?: Header<"X-API-Key">;
}

export interface IdentityProvider extends BaseModel {
  name: string;
  domainHint: string;
  hostnames: string[];
}

/**
 * Permission is a union of Entity (represented as scope) and one of its Action
 */
export interface Permission extends BaseModel {
  scope: Scope;
  action: string;
  key: string; //`${Permission["scope"]}:${Permission["action"]}`;
}

export interface Role extends TenantBaseModel {
  name: string;
  permissions: Permission[];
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
  aud: Entity["scope"][];
  tid: tenantId;
  pids: Project["id"][];
  scp: Permission["key"][];
  iat: number;
  exp: number;
}
