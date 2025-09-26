import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Client, { Local } from "../../service-client";

// Create client with API key authentication
const client = new Client(Local, {
  auth: {
    apiKey: "aCq994mAI0YyHm8XjdowU9Nfezjoc7D20uK7zHybHag",
  },
});

// ================================
// QUERY KEY FACTORIES
// ================================

export const variableKeys = {
  all: ["variables"] as const,

  // Configuration service keys (single configuration per flow)
  configuration: (configurationId: string) =>
    [...variableKeys.all, "configuration", configurationId] as const,
  configurationByFlow: (flowId: string) =>
    [...variableKeys.all, "configuration", "flow", flowId] as const,

  // Secret service keys (hardcoded environment)
  secrets: () => [...variableKeys.all, "secrets"] as const,
  secretsByEnvironment: (environmentId: string) =>
    [...variableKeys.secrets(), "environment", environmentId] as const,
};

// ================================
// API FUNCTIONS
// ================================

const configurationApi = {
  getById: (
    params: Parameters<typeof client.configuration.getConfiguration>[0],
  ) => client.configuration.getConfiguration(params),
  create: (
    params: Parameters<typeof client.configuration.createConfiguration>[0],
  ) => client.configuration.createConfiguration(params),
  update: (
    params: Parameters<typeof client.configuration.updateConfiguration>[0],
  ) => client.configuration.updateConfiguration(params),
};

const secretApi = {
  listVariables: (params: Parameters<typeof client.secret.listVariables>[0]) =>
    client.secret.listVariables(params),
  upsertVariable: (
    params: Parameters<typeof client.secret.upsertVariable>[0],
  ) => client.secret.upsertVariable(params),
};

// ================================
// CONFIGURATION SERVICE HOOKS
// ================================

/**
 * Get single configuration by ID (contains all local variables as key-value pairs)
 */
export const useConfiguration = (configurationId: string) => {
  return useQuery({
    queryKey: variableKeys.configuration(configurationId),
    queryFn: () => configurationApi.getById({ id: configurationId }),
    enabled: !!configurationId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

/**
 * Create new configuration for a flow (to store local variables)
 */
export const useCreateConfiguration = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: configurationApi.create,
    onSuccess: (data, variables) => {
      // Set the new configuration data in cache if it has an id
      if (data && typeof data === "object" && "id" in data) {
        queryClient.setQueryData(
          variableKeys.configuration(String(data.id)),
          data,
        );
      }
    },
  });
};

/**
 * Update configuration (to modify local variables)
 */
export const useUpdateConfiguration = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: configurationApi.update,
    onSuccess: (data, variables) => {
      // Update the specific configuration in cache
      queryClient.setQueryData(variableKeys.configuration(variables.id), data);
    },
  });
};

// ================================
// SECRET SERVICE HOOKS
// ================================

/**
 * List secrets from secret service (using hardcoded environment ID)
 */
export const useSecretVariables = (
  params: Parameters<typeof secretApi.listVariables>[0],
) => {
  const { environmentId, ...queryParams } = params;

  return useQuery({
    queryKey: [
      ...variableKeys.secretsByEnvironment(environmentId),
      queryParams,
    ],
    queryFn: () => secretApi.listVariables(params),
    enabled: !!environmentId,
    staleTime: 2 * 60 * 1000, // 2 minutes - secrets might change more frequently
  });
};

/**
 * Create/update secret variable
 */
export const useUpsertSecretVariable = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: secretApi.upsertVariable,
    onSuccess: (data, variables) => {
      // Invalidate secret variables list for this environment
      queryClient.invalidateQueries({
        queryKey: variableKeys.secretsByEnvironment(variables.environmentId),
      });
    },
  });
};

// ================================
// COMBINED HOOKS FOR UI
// ================================

/**
 * Combined hook to get both local variables (from configuration) and secrets for a flow
 */
export const useFlowVariables = (params: {
  configurationId?: string;
  environmentId?: string;
  includeSecrets?: boolean;
}) => {
  const { configurationId, environmentId, includeSecrets = true } = params;

  // Get local variables from configuration service (single configuration with key-value pairs)
  const configurationQuery = useConfiguration(configurationId || "");

  // Get secrets from secret service (using hardcoded environment ID)
  const secretsQuery = useSecretVariables({
    environmentId: environmentId || "",
    includeSecrets,
  });

  return {
    // Configuration data (contains local variables as key-value pairs)
    configuration: configurationQuery.data,
    configurationLoading: configurationQuery.isLoading,
    configurationError: configurationQuery.error,

    // Secrets data
    secrets: secretsQuery.data,
    secretsLoading: secretsQuery.isLoading,
    secretsError: secretsQuery.error,

    // Combined loading state
    isLoading:
      configurationQuery.isLoading ||
      (environmentId ? secretsQuery.isLoading : false),

    // Combined error state
    error: configurationQuery.error || secretsQuery.error,

    // Refetch functions
    refetchConfiguration: configurationQuery.refetch,
    refetchSecrets: secretsQuery.refetch,
    refetchAll: () => {
      configurationQuery.refetch();
      if (environmentId) secretsQuery.refetch();
    },
  };
};
