// Temporary utility for getting app context
// TODO: Replace with actual context/auth system

export interface AppContext {
  organizationId: string;
  workspaceId: string;
  userId?: string;
}

// Temporary hardcoded values for development
export const getAppContext = (): AppContext => {
  // TODO: Get these from authentication context or environment
  return {
    organizationId: "00000000-bcb6-44c3-904f-51d88c667da9",
    workspaceId: "00000000-c85c-4737-ae7f-e08c20a82166",
    userId: "default-user-id",
  };
};

// Helper to get the API base URL
export const getApiBaseUrl = (): string => {
  // TODO: Configure based on environment
  return process.env.NODE_ENV === "production"
    ? "/api"
    : "http://localhost:4000"; // Encore's default port
};
