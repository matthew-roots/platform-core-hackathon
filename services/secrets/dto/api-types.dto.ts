/**
 * API request and response type definitions for the secrets service
 *
 * Centralizes all API interfaces to maintain consistency and
 * enable reuse across the service.
 */

// Environment Management Types
export interface CreateEnvironmentRequestDto {
  environmentId?: string; // Optional - will auto-generate UUID v7 if not provided
  name: string;
  createdBy: string;
}

// Health Check Types
export interface HealthCheckResponseDto {
  status: string;
  timestamp: string; // ISO date string
  services: Record<string, string>;
}
