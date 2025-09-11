// Azure Table Storage Entity interfaces based on TDD specification

import { VariableScope } from "../dto/variable-resolution.dto";

export interface EnvironmentEntity {
  PartitionKey: string; // orgId
  RowKey: string; // envId
  Name: string; // "Dev", "Prod", "Staging"
  Description?: string;
  CreatedBy: string; // userId
  CreatedAt: Date;
}

export interface EnvVariableEntity {
  PartitionKey: string; // envId
  RowKey: string; // "scope:key[:flowId|projectId|workspaceId]"
  Scope: VariableScope;
  WorkspaceId?: string; // nullable depending on scope
  ProjectId?: string; // nullable depending on scope
  FlowId?: string; // nullable depending on scope
  ValueEnc: string; // AES-256-GCM encrypted ciphertext
  Nonce: string; // GCM nonce for encryption
  Version: number; // for idempotency
  CreatedBy: string; // userId
  CreatedAt: Date;
  UpdatedAt?: Date;
}
