/**
 * API request and response type definitions for the secrets service
 *
 * Centralizes all API interfaces to maintain consistency and
 * enable reuse across the service.
 */

import { Query } from "encore.dev/api";
import { Min, Max } from "encore.dev/validate";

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

export interface EnvironmentResponseDto {
  environmentId: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: string;
} // Health Check Types
export interface HealthCheckResponseDto {
  status: string;
  timestamp: string; // ISO date string
  services: Record<string, string>;
}
