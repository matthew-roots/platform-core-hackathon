/**
 * Temporal Service Interfaces
 * Service-level interfaces for Temporal integration
 */

// =============================================================================
// TEMPORAL HEALTH & SYSTEM TYPES  
// =============================================================================

export interface SystemInfo {
  serverVersion?: string;
  capabilities?: {
    signalAndQueryHeader?: boolean;
    internalErrorDifferentiation?: boolean;
    activityFailureIncludeHeartbeat?: boolean;
    supportsSchedules?: boolean;
  };
}

export interface TemporalHealthCheckResponse {
  status: "healthy" | "unhealthy";
  message: string;
  systemInfo?: SystemInfo;
}

// =============================================================================
// SERVICE INTERFACES
// =============================================================================

export interface TemporalServiceInterface {
  healthCheck(): Promise<TemporalHealthCheckResponse>;
}
