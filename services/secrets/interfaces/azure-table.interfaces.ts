// Azure Table Storage Entity interfaces based on TDD specification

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
  RowKey: string; // "scope:key[:flowId|agentId|workspaceId]"
  Scope: "workspace" | "agent" | "flow";
  WorkspaceId?: string; // nullable depending on scope
  AgentId?: string; // nullable depending on scope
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
  AgentId: string;
  EnvironmentId: string; // Required field for environment tagging
  Status: string;
  CreatedBy: string;
  CreatedAt: Date;
}

export interface SecretExpirationEntity {
  PartitionKey: "SECRET_EXPIRATION"; // Fixed value for all secret expirations
  RowKey: string; // secretName (e.g., "workflow-12345")
  ExpiresAt: Date; // When to cleanup this secret
  WorkItemId: string; // Associated work item for tracking
  SecretPath?: string; // Local file path (local mode only)
  OrganizationId?: string; // For audit trail
  EnvironmentId?: string; // For audit trail
  CreatedAt: Date; // When the secret was created
  CleanedUp?: boolean; // Flag to prevent double cleanup
  CleanupAttempts?: number; // Track retry attempts
  LastCleanupError?: string; // Last cleanup failure reason
}

// Table Storage Client configuration
export interface TableStorageConfig {
  connectionString: string;
  organizationsTable: string;
  environmentsTable: string;
  variablesTable: string;
  workItemsTable: string;
  secretExpirationTable: string;
}

// Local development configuration for mocking Azure Table Storage
export interface LocalTableStorageConfig {
  enabled: boolean;
  dataPath: string; // Path to local JSON files for mocked data
}
