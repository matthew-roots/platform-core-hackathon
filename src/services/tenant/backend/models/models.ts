import { BaseModel, TenantBaseModel } from "@/types/base-models";

export interface Tenant extends BaseModel {
  name: string;
  decisionTreeId?: number | null;

  projects?: Project[];
}

export interface Project extends TenantBaseModel {
  name: string;
}
