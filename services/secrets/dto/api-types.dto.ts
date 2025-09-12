/**
 * API request and response type definitions for the secrets service
 *
 * Centralizes all API interfaces to maintain consistency and
 * enable reuse across the service.
 */

import { Query } from "encore.dev/api";
import { Min, Max } from "encore.dev/validate";

// Import VariableScope from variable-resolution.dto.ts
import type { VariableScope } from "./variable-resolution.dto";

// Environment Types
export interface CreateEnvironmentRequestDto {
  name: string;
  description?: string;
  environmentId?: string;
  createdBy: string;
}

export interface ListEnvironmentsRequestDto {
  page?: Query<number & (Min<1> & Max<100>)>; // Standard page parameter following platform conventions
}

export interface UpdateEnvironmentRequestDto {
  name?: string;
  description?: string;
}

export interface EnvironmentResponseDto {
  environmentId: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: string;
}

// Variable Types
export interface UpsertVariableRequestDto {
  environmentId: string;
  scope: VariableScope;
  key: string;
  value: string;
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
  createdBy: string;
}

export interface ListVariablesRequestDto {
  environmentId: string;
  scope?: Query<VariableScope>;
  includeSecrets?: Query<boolean>;
  page?: Query<number & (Min<1> & Max<100>)>; // Standard page parameter following platform conventions
}

export interface VariableResponseDto {
  varId: string;
  scope: VariableScope;
  key: string;
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
  createdBy: string;
  success: boolean;
  version: number;
}

// Health Check Types
export interface HealthCheckResponseDto {
  status: string;
  timestamp: string; // ISO date string
  services: Record<string, string>;
}
