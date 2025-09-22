// Azure Table Storage Entity interfaces based on TDD specification

import { VariableScope } from "../dto/variable-scope.dto";

export interface EnvironmentEntity {
  PartitionKey: string; // organizationId
  RowKey: string; // "${organizationId}:${environmentId}"
  EnvironmentId: string; // environmentId for easier querying
  OrganizationId: string; // organizationId for easier querying
  Name: string; // "Dev", "Prod", "Staging"
  Description?: string;
  CreatedBy: string; // userId
  CreatedAt: Date;
}

export interface EnvVariableEntity {
  PartitionKey: string; // organizationId
  RowKey: string; // "${environmentId}:${scope}:${key}"
  VarId: string; // UUIDv7 for the variable
  OrganizationId: string; // organizationId for easier querying
  EnvironmentId: string; // environmentId for easier querying
  Scope: VariableScope;
  Key: string; // variable key for easier querying
  WorkspaceId?: string; // nullable depending on scope
  ProjectId?: string; // nullable depending on scope
  FlowId?: string; // nullable depending on scope
  ValueEnc: string; // AES-256-GCM encrypted ciphertext
  Version: number; // for idempotency
  CreatedBy: string; // userId
  CreatedAt: Date;
  UpdatedBy?: string; // userId
  UpdatedAt?: Date;
}

export interface EnvVariableVersionEntity {
  Key: string; // variable key for easier querying
  WorkspaceId?: string; // nullable depending on scope
  ProjectId?: string; // nullable depending on scope
  FlowId?: string; // nullable depending on scope
  ValueEnc: string; // AES-256-GCM encrypted ciphertext
  Version: number; // for idempotency
  UpdatedBy?: string; // userId
  UpdatedAt?: Date;
}
