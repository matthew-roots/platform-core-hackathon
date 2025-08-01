import { BaseModel } from "./base-models";
import { Project } from "./project";

export interface Tenant extends BaseModel {
  name: string;
  decisionTreeId?: number | null;

  projects?: Project[];
}
