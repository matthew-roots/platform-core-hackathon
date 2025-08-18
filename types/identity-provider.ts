import { BaseModel } from "./base-models";

export interface IdentityProvider extends BaseModel {
  name: string;
  domainHint: string;
  hostnames: string[];
}
