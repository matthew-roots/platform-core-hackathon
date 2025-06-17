import { BaseModel, TenantBaseModel } from "@/_shared/base-models";

export interface Tenant extends BaseModel {
  name: string;
  decisionTreeId?: number | null;

  projects?: Project[];
}

export interface Project extends TenantBaseModel {
  name: string;
}
