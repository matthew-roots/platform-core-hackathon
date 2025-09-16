export interface HealthCheckResponseDto {
  status: string;
  timestamp: string; // ISO date string
  services: Record<string, string>;
}
