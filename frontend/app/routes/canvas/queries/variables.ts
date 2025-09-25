import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Client, { Local } from '../../../../service-client';

const client = new Client(Local);

// ================================
// QUERY KEY FACTORIES
// ================================

export const variableKeys = {
  all: ['variables'] as const,
  
  // Configuration service keys
  configurations: () => [...variableKeys.all, 'configurations'] as const,
  configuration: (id: string) => [...variableKeys.configurations(), id] as const,
  configurationsByFlow: (flowId: string) => [...variableKeys.configurations(), 'flow', flowId] as const,
  
  // Secret service keys  
  environments: () => [...variableKeys.all, 'environments'] as const,
  environment: (environmentId: string) => [...variableKeys.environments(), environmentId] as const,
  secrets: () => [...variableKeys.all, 'secrets'] as const,
  secretsByEnvironment: (environmentId: string) => [...variableKeys.secrets(), 'environment', environmentId] as const,
  secretsByEnvironmentAndFlow: (environmentId: string, flowId: string) => 
    [...variableKeys.secretsByEnvironment(environmentId), 'flow', flowId] as const,
};

// ================================
// API FUNCTIONS
// ================================

const configurationApi = {
  list: (params?: Parameters<typeof client.configuration.listConfigurations>[0]) =>
    client.configuration.listConfigurations(params || {}),
  getById: (params: Parameters<typeof client.configuration.getConfiguration>[0]) =>
    client.configuration.getConfiguration(params),
  create: (params: Parameters<typeof client.configuration.createConfiguration>[0]) =>
    client.configuration.createConfiguration(params),
  update: (params: Parameters<typeof client.configuration.updateConfiguration>[0]) =>
    client.configuration.updateConfiguration(params),
  delete: (params: Parameters<typeof client.configuration.deleteConfiguration>[0]) =>
    client.configuration.deleteConfiguration(params),
};

const secretApi = {
  listEnvironments: (params?: Parameters<typeof client.secret.listEnvironments>[0]) =>
    client.secret.listEnvironments(params || {}),
  getEnvironment: (params: Parameters<typeof client.secret.getEnvironment>[0]) =>
    client.secret.getEnvironment(params),
  createEnvironment: (params: Parameters<typeof client.secret.createEnvironment>[0]) =>
    client.secret.createEnvironment(params),
  updateEnvironment: (params: Parameters<typeof client.secret.updateEnvironment>[0]) =>
    client.secret.updateEnvironment(params),
  deleteEnvironment: (params: Parameters<typeof client.secret.deleteEnvironment>[0]) =>
    client.secret.deleteEnvironment(params),
  listVariables: (params: Parameters<typeof client.secret.listVariables>[0]) =>
    client.secret.listVariables(params),
  upsertVariable: (params: Parameters<typeof client.secret.upsertVariable>[0]) =>
    client.secret.upsertVariable(params),
  resolveVariables: (params: Parameters<typeof client.secret.resolveVariables>[0]) =>
    client.secret.resolveVariables(params),
  getVariableVersion: (params: Parameters<typeof client.secret.getVariableVersion>[0]) =>
    client.secret.getVariableVersion(params),
};

// ================================
// CONFIGURATION SERVICE HOOKS
// ================================

/**
 * List configurations (local variables)
 */
export const useConfigurations = (params?: Parameters<typeof configurationApi.list>[0]) => {
  return useQuery({
    queryKey: [...variableKeys.configurations(), params],
    queryFn: () => configurationApi.list(params),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

/**
 * Get single configuration by ID
 */
export const useConfiguration = (id: string) => {
  return useQuery({
    queryKey: variableKeys.configuration(id),
    queryFn: () => configurationApi.getById({ id }),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });
};

/**
 * Create new configuration (local variable)
 */
export const useCreateConfiguration = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: configurationApi.create,
    onSuccess: (data, variables) => {
      // Invalidate and refetch configurations list
      queryClient.invalidateQueries({ queryKey: variableKeys.configurations() });
      
      // Set the new configuration data in cache if it has an id
      if (data && typeof data === 'object' && 'id' in data) {
        queryClient.setQueryData(variableKeys.configuration(String(data.id)), data);
      }
    },
  });
};

/**
 * Update existing configuration
 */
export const useUpdateConfiguration = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: configurationApi.update,
    onSuccess: (data, variables) => {
      // Update the specific configuration in cache
      queryClient.setQueryData(variableKeys.configuration(variables.id), data);
      
      // Invalidate configurations list to refresh
      queryClient.invalidateQueries({ queryKey: variableKeys.configurations() });
    },
  });
};

/**
 * Delete configuration
 */
export const useDeleteConfiguration = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: configurationApi.delete,
    onSuccess: (_, variables) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: variableKeys.configuration(variables.id) });
      
      // Invalidate configurations list
      queryClient.invalidateQueries({ queryKey: variableKeys.configurations() });
    },
  });
};

// ================================
// SECRET SERVICE HOOKS
// ================================

/**
 * List environments
 */
export const useEnvironments = (params?: Parameters<typeof secretApi.listEnvironments>[0]) => {
  return useQuery({
    queryKey: [...variableKeys.environments(), params],
    queryFn: () => secretApi.listEnvironments(params),
    staleTime: 10 * 60 * 1000, // 10 minutes - environments change less frequently
  });
};

/**
 * Get single environment
 */
export const useEnvironment = (environmentId: string) => {
  return useQuery({
    queryKey: variableKeys.environment(environmentId),
    queryFn: () => secretApi.getEnvironment({ environmentId }),
    enabled: !!environmentId,
    staleTime: 10 * 60 * 1000,
  });
};

/**
 * List variables/secrets from secret service
 */
export const useSecretVariables = (params: Parameters<typeof secretApi.listVariables>[0]) => {
  const { environmentId, flowId, ...queryParams } = params;
  
  return useQuery({
    queryKey: flowId 
      ? variableKeys.secretsByEnvironmentAndFlow(environmentId, flowId)
      : [...variableKeys.secretsByEnvironment(environmentId), queryParams],
    queryFn: () => secretApi.listVariables(params),
    enabled: !!environmentId,
    staleTime: 2 * 60 * 1000, // 2 minutes - secrets might change more frequently
  });
};

/**
 * Resolve variables (get actual values for DSL execution)
 */
export const useResolveVariables = (params: Parameters<typeof secretApi.resolveVariables>[0]) => {
  return useQuery({
    queryKey: [...variableKeys.secretsByEnvironment(params.environmentId), 'resolve', params],
    queryFn: () => secretApi.resolveVariables(params),
    enabled: !!params.environmentId,
    staleTime: 1 * 60 * 1000, // 1 minute - resolved values should be fresh
    // Don't retry on failure for security reasons
    retry: false,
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
        queryKey: variableKeys.secretsByEnvironment(variables.environmentId) 
      });
      
      // If flowId was provided, also invalidate flow-specific queries
      if (variables.flowId) {
        queryClient.invalidateQueries({ 
          queryKey: variableKeys.secretsByEnvironmentAndFlow(variables.environmentId, variables.flowId) 
        });
      }
      
      // Invalidate resolve queries since they might be affected
      queryClient.invalidateQueries({ 
        queryKey: [...variableKeys.secretsByEnvironment(variables.environmentId), 'resolve'] 
      });
    },
  });
};

/**
 * Create new environment
 */
export const useCreateEnvironment = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: secretApi.createEnvironment,
    onSuccess: (data) => {
      // Invalidate environments list
      queryClient.invalidateQueries({ queryKey: variableKeys.environments() });
      
      // Set the new environment data in cache if it has an id
      if (data && typeof data === 'object' && 'id' in data) {
        queryClient.setQueryData(variableKeys.environment(String(data.id)), data);
      }
    },
  });
};

/**
 * Update environment
 */
export const useUpdateEnvironment = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: secretApi.updateEnvironment,
    onSuccess: (data, variables) => {
      // Update the specific environment in cache
      queryClient.setQueryData(variableKeys.environment(variables.environmentId), data);
      
      // Invalidate environments list to refresh
      queryClient.invalidateQueries({ queryKey: variableKeys.environments() });
    },
  });
};

/**
 * Delete environment
 */
export const useDeleteEnvironment = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: secretApi.deleteEnvironment,
    onSuccess: (_, variables) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: variableKeys.environment(variables.environmentId) });
      
      // Remove all related secret variables
      queryClient.removeQueries({ queryKey: variableKeys.secretsByEnvironment(variables.environmentId) });
      
      // Invalidate environments list
      queryClient.invalidateQueries({ queryKey: variableKeys.environments() });
    },
  });
};

// ================================
// COMBINED HOOKS FOR UI
// ================================

/**
 * Combined hook to get both local variables and secrets for a flow
 */
export const useFlowVariables = (params: {
  flowId?: string;
  environmentId?: string;
  includeSecrets?: boolean;
}) => {
  const { flowId, environmentId, includeSecrets = true } = params;
  
  // Get local variables from configuration service
  const configurationsQuery = useConfigurations(flowId ? { flowId } : undefined);
  
  // Get secrets from secret service (only if environmentId is provided)
  const secretsQuery = useSecretVariables({
    environmentId: environmentId || '',
    flowId,
    includeSecrets,
    scope: flowId ? 'flow' : undefined,
  });
  
  return {
    // Configuration data
    configurations: configurationsQuery.data,
    configurationsLoading: configurationsQuery.isLoading,
    configurationsError: configurationsQuery.error,
    
    // Secrets data
    secrets: secretsQuery.data,
    secretsLoading: secretsQuery.isLoading,
    secretsError: secretsQuery.error,
    
    // Combined loading state
    isLoading: configurationsQuery.isLoading || (environmentId ? secretsQuery.isLoading : false),
    
    // Combined error state
    error: configurationsQuery.error || secretsQuery.error,
    
    // Refetch functions
    refetchConfigurations: configurationsQuery.refetch,
    refetchSecrets: secretsQuery.refetch,
    refetchAll: () => {
      configurationsQuery.refetch();
      if (environmentId) secretsQuery.refetch();
    },
  };
};

/**
 * Hook to get variable version history
 */
export const useVariableVersion = (params: Parameters<typeof secretApi.getVariableVersion>[0]) => {
  return useQuery({
    queryKey: [...variableKeys.secretsByEnvironment(params.environmentId), 'version', params.varId, params.version],
    queryFn: () => secretApi.getVariableVersion(params),
    enabled: !!params.environmentId && !!params.varId && params.version > 0,
    staleTime: 30 * 60 * 1000, // 30 minutes - version history doesn't change
  });
};
