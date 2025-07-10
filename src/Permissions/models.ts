import { BaseModel, Scope, tenantId } from "@/_shared/base-models";

/**
 * Permission is a union of Entity (represented as scope) and one of its Action
 */
export interface Permission extends BaseModel {
  scope: Scope;
  action: string;
  key: string; //`${Permission["scope"]}:${Permission["action"]}`;
  tenantId?: tenantId;
}

export interface Role extends BaseModel {
  tenantId?: tenantId | null;
  name: string;
  permissions: Permission[];
}
