export type Action = string;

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
  readonly public: boolean;
}

export type Scope = string;

export interface OrganizationBaseModel extends BaseModel {
  organizationId: organizationId;
}

export type organizationId = string;

export type OmitMetadata<T> = Omit<
  T,
  "createdAt" | "createdBy" | "updatedAt" | "updatedBy"
>;
