import { MatchesRegexp } from "encore.dev/validate";
import { IsUUID } from "@/_shared/validations";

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
// export interface Entity<A extends string> {
//   scope: string;
//   actions: readonly A[]; // Use 'readonly' for immutability
// }

export type Scope = string; // & MatchesRegexp<"^[a-z-]+$">;

export interface TenantBaseModel extends BaseModel {
  tenantId: tenantId;
}

export type tenantId = string;

export type OmitMetadata<T> = Omit<
  T,
  "createdAt" | "createdBy" | "updatedAt" | "updatedBy"
>;
