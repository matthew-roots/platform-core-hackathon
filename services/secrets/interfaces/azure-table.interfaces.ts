// Azure Table Storage Entity interfaces based on TDD specification

import { VariableScope } from "../dto/variable-resolution.dto";

export interface OrganizationEntity {
  PartitionKey: "ORG"; // Fixed value for all organizations
  RowKey: string; // orgId
  Name: string;
  EncryptionKeyRef: string; // K8S Secret reference or local mock key
  CreatedAt: Date;
}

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

export interface WorkItemEntity {
  PartitionKey: string; // orgId
  RowKey: string; // workItemId
  FlowId: string;
  ProjectId: string;
  EnvironmentId: string; // Required field for environment tagging
  Status: string;
  CreatedBy: string;
  CreatedAt: Date;
}

// Table Storage Client configuration
export interface TableStorageConfig {
  connectionString: string;
  organizationsTable: string;
  environmentsTable: string;
  variablesTable: string;
  workItemsTable: string;
}

// Local development configuration for mocking Azure Table Storage
export interface LocalTableStorageConfig {
  enabled: boolean;
  dataPath: string; // Path to local JSON files for mocked data
}
