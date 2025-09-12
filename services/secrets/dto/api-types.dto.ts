/**
 * API request and response type definitions for the secrets service
 *
 * Centralizes all API interfaces to maintain consistency and
 * enable reuse across the service.
 */

// Environment Management Types
export interface CreateEnvironmentRequest {
  environmentId?: string; // Optional - will auto-generate UUID v7 if not provided
  name: string;
  createdBy: string;
}

export interface CreateEnvironmentResponse {
  success: boolean;
  environmentId: string;
}

export interface ListEnvironmentsResponse {
  environments: EnvironmentSummary[];
}

export interface EnvironmentSummary {
  environmentId: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: string; // ISO date string
}

// Variable Management Types
export interface UpsertVariableRequest {
  environmentId: string;
  name: string;
  value: string;
  isSecret: boolean;
  scope: "environment" | "workspace" | "project" | "flow";
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
  createdBy: string;
}

export interface UpsertVariableResponse {
  success: boolean;
  variableId: string;
  message: string;
}

export interface ListVariablesRequest {
  environmentId: string;
  scope?: "environment" | "workspace" | "project" | "flow";
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
}

export interface ListVariablesResponse {
  variables: VariableSummary[];
}

export interface VariableSummary {
  variableId: string;
  name: string;
  scope: "environment" | "workspace" | "project" | "flow";
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
  isSecret: boolean;
  createdBy: string;
  createdAt: string; // ISO date string
  updatedAt?: string; // ISO date string
}

// Health Check Types
export interface HealthCheckResponse {
  status: "healthy" | "unhealthy";
  timestamp: string; // ISO date string
  dependencies: {
    tableStorage: "healthy" | "unhealthy";
    encryption: "healthy" | "unhealthy";
  };
}
