import { BaseModel } from "./base-models";
import { Project } from "./project";

export interface Organization extends BaseModel {
  name: string;
  decisionTreeId?: number | null;

  projects?: Project[];
}
