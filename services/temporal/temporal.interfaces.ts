export interface TemporalHealthCheckResponse {
  status: "healthy" | "unhealthy";
  message: string;
  systemInfo?: any;
}

export interface TemporalServiceInterface {
  healthCheck(): Promise<TemporalHealthCheckResponse>;
}
