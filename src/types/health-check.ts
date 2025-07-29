export enum HealthCheckStatus {
  healthy = "healthy",
  unhealthy = "unhealthy",
}
export interface HealthCheckResponse {
  status: HealthCheckStatus;
  info?: Record<string, HealthCheckStatus>;
  error?: string;
  // see https://rootsautomation.atlassian.net/wiki/spaces/ENG/pages/3114762272/Health+Check+Requirements
  dependencies?: Record<string, boolean>;
}
