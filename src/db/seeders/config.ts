
export type Environment = 'development' | 'test' | 'production' | 'local';

export interface SeedConfig {
  environment: Environment;
  generateTestData: boolean;
  dataAmounts: {
    users: number;
    identityProviders: number;
    tenants: number;
    projects: { min: number; max: number };
    apiKeys: number;
    maxPermissionsPerUser: number;
    maxRolesPerTenant: number;
  };
  defaults: {
    defaultUserId: string;
    fakerSeed: number;
  };
}

/**
 * Get the current environment
 */
export function getCurrentEnvironment(): Environment {
  // Check Encore metadata first
  try {
    const { appMeta } = require('encore.dev');
    const meta = appMeta();
    if (meta?.environment?.type) {
      return meta.environment.type as Environment;
    }
  } catch {
    // Fallback to NODE_ENV if Encore metadata not available
  }
  
  const nodeEnv = process.env.NODE_ENV?.toLowerCase() as Environment;
  return nodeEnv || 'development';
}

/**
 * Create seed configuration based on environment
 */
export function createSeedConfig(environment?: Environment): SeedConfig {
  const env = environment || getCurrentEnvironment();
  
  const baseConfig: SeedConfig = {
    environment: env,
    generateTestData: false,
    dataAmounts: {
      users: 0,
      identityProviders: 0,
      tenants: 0,
      projects: { min: 0, max: 0 },
      apiKeys: 0,
      maxPermissionsPerUser: 0,
      maxRolesPerTenant: 0,
    },
    defaults: {
      defaultUserId: "00000000-0000-0000-0000-000000000000",
      fakerSeed: 88,
    },
  };

  switch (env) {
    case 'production':
      // Production: Only base/required data
      return {
        ...baseConfig,
        generateTestData: false,
      };

    case 'test':
      // Test: Limited test data for reliable testing
      return {
        ...baseConfig,
        generateTestData: true,
        dataAmounts: {
          users: 5,
          identityProviders: 2,
          tenants: 3,
          projects: { min: 1, max: 2 },
          apiKeys: 3,
          maxPermissionsPerUser: 3,
          maxRolesPerTenant: 2,
        },
      };

    case 'development':
    case 'local':
    default:
      // Development/Local: Rich test data for development
      return {
        ...baseConfig,
        generateTestData: true,
        dataAmounts: {
          users: 10,
          identityProviders: 5,
          tenants: 10,
          projects: { min: 1, max: 5 },
          apiKeys: 10,
          maxPermissionsPerUser: 5,
          maxRolesPerTenant: 3,
        },
      };
  }
}
