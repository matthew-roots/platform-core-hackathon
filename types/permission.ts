import { BaseModel, Scope, tenantId } from "./base-models";

/**
 * Permission is a union of Entity (represented as scope) and one of its Action
 */
export interface Permission extends BaseModel {
  scope: Scope;
  action: string;
  key: string; //`${Permission["scope"]}:${Permission["action"]}`;
  tenantId?: tenantId;
}
