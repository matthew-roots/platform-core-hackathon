import { MatchesRegexp } from "encore.dev/validate";
import { IsUUID } from "./validations";

export type Action = string; // & MatchesRegexp<"^[a-z-]+$">;

export interface BaseModel {
  readonly id: string;
  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt?: Date | null;
  readonly updatedBy?: string | null;
}

// The eventual purpose of this type is to be a base type of all entities
export interface Entity {
  readonly scope: Scope;
  readonly actions: Action[];
}

export type Scope = string; // & MatchesRegexp<"^[a-z-]+$">;

export interface TenantBaseModel extends BaseModel {
  tenantId: tenantId;
}

export type tenantId = string;
