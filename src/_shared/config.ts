// import { secret } from "encore.dev/config";
// import { APIError } from "encore.dev/api";

// /**
//  * Centralized configuration management
//  */
// export class ConfigManager {
//   // Database Configuration
//   static readonly DATABASE = {
//     MAX_CONNECTIONS: parseInt(process.env.DB_MAX_CONNECTIONS || "10"),
//     QUERY_TIMEOUT: parseInt(process.env.DB_QUERY_TIMEOUT || "30000"),
//     CONNECTION_TIMEOUT: parseInt(process.env.DB_CONNECTION_TIMEOUT || "10000"),
//     LOG_QUERIES: process.env.NODE_ENV === "development",
//   };

//   // Authentication Configuration
//   static readonly AUTH = {
//     JWT_EXPIRY: process.env.JWT_EXPIRY || "24h",
//     REFRESH_TOKEN_EXPIRY: process.env.REFRESH_TOKEN_EXPIRY || "7d",
//     API_KEY_PREFIX: process.env.API_KEY_PREFIX || "ak",
//     PASSWORD_RESET_EXPIRY: parseInt(
//       process.env.PASSWORD_RESET_EXPIRY || "3600000",
//     ), // 1 hour in ms
//     MAX_LOGIN_ATTEMPTS: parseInt(process.env.MAX_LOGIN_ATTEMPTS || "5"),
//     LOCKOUT_DURATION: parseInt(process.env.LOCKOUT_DURATION || "900000"), // 15 minutes in ms
//   };

//   // Rate Limiting Configuration
//   static readonly RATE_LIMITING = {
//     WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"), // 15 minutes
//     MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100"),
//     SKIP_SUCCESSFUL_REQUESTS: process.env.RATE_LIMIT_SKIP_SUCCESS === "true",
//   };

//   // File Upload Configuration
//   static readonly FILE_UPLOAD = {
//     MAX_SIZE_MB: parseInt(process.env.FILE_UPLOAD_MAX_SIZE_MB || "10"),
//     ALLOWED_EXTENSIONS: (
//       process.env.FILE_UPLOAD_ALLOWED_EXTENSIONS || "jpg,jpeg,png,pdf,doc,docx"
//     ).split(","),
//     STORAGE_PATH: process.env.FILE_UPLOAD_STORAGE_PATH || "./uploads",
//   };

//   // Pagination Configuration
//   static readonly PAGINATION = {
//     DEFAULT_LIMIT: parseInt(process.env.PAGINATION_DEFAULT_LIMIT || "10"),
//     MAX_LIMIT: parseInt(process.env.PAGINATION_MAX_LIMIT || "100"),
//   };

//   // Security Configuration
//   static readonly SECURITY = {
//     BCRYPT_ROUNDS: parseInt(process.env.BCRYPT_ROUNDS || "12"),
//     SESSION_TIMEOUT: parseInt(process.env.SESSION_TIMEOUT || "1800000"), // 30 minutes
//     CSRF_TOKEN_LENGTH: parseInt(process.env.CSRF_TOKEN_LENGTH || "32"),
//     API_KEY_LENGTH: parseInt(process.env.API_KEY_LENGTH || "32"),
//   };

//   // External Services Configuration
//   static readonly EXTERNAL_SERVICES = {
//     TIMEOUT: parseInt(process.env.EXTERNAL_SERVICE_TIMEOUT || "10000"),
//     RETRY_ATTEMPTS: parseInt(
//       process.env.EXTERNAL_SERVICE_RETRY_ATTEMPTS || "3",
//     ),
//     RETRY_DELAY: parseInt(process.env.EXTERNAL_SERVICE_RETRY_DELAY || "1000"),
//   };

//   // Monitoring Configuration
//   static readonly MONITORING = {
//     METRICS_RETENTION: parseInt(process.env.METRICS_RETENTION || "1000"),
//     HEALTH_CHECK_INTERVAL: parseInt(
//       process.env.HEALTH_CHECK_INTERVAL || "60000",
//     ),
//     MEMORY_MONITOR_INTERVAL: parseInt(
//       process.env.MEMORY_MONITOR_INTERVAL || "60000",
//     ),
//   };

//   // Environment Configuration
//   static readonly ENVIRONMENT = {
//     NODE_ENV: process.env.NODE_ENV || "development",
//     IS_PRODUCTION: process.env.NODE_ENV === "production",
//     IS_DEVELOPMENT: process.env.NODE_ENV === "development",
//     IS_TEST: process.env.NODE_ENV === "test",
//   };

//   // Validation Configuration
//   static readonly VALIDATION = {
//     MAX_STRING_LENGTH: parseInt(
//       process.env.VALIDATION_MAX_STRING_LENGTH || "1000",
//     ),
//     MAX_JSON_SIZE_KB: parseInt(
//       process.env.VALIDATION_MAX_JSON_SIZE_KB || "100",
//     ),
//   };

//   /**
//    * Validates that all required configuration is present
//    */
//   static validateConfiguration(): void {
//     const errors: string[] = [];

//     // Validate database configuration
//     if (this.DATABASE.MAX_CONNECTIONS <= 0) {
//       errors.push("DB_MAX_CONNECTIONS must be greater than 0");
//     }

//     if (this.DATABASE.QUERY_TIMEOUT <= 0) {
//       errors.push("DB_QUERY_TIMEOUT must be greater than 0");
//     }

//     // Validate authentication configuration
//     if (this.AUTH.MAX_LOGIN_ATTEMPTS <= 0) {
//       errors.push("MAX_LOGIN_ATTEMPTS must be greater than 0");
//     }

//     if (this.AUTH.LOCKOUT_DURATION <= 0) {
//       errors.push("LOCKOUT_DURATION must be greater than 0");
//     }

//     // Validate rate limiting configuration
//     if (this.RATE_LIMITING.MAX_REQUESTS <= 0) {
//       errors.push("RATE_LIMIT_MAX_REQUESTS must be greater than 0");
//     }

//     if (this.RATE_LIMITING.WINDOW_MS <= 0) {
//       errors.push("RATE_LIMIT_WINDOW_MS must be greater than 0");
//     }

//     // Validate pagination configuration
//     if (
//       this.PAGINATION.DEFAULT_LIMIT <= 0 ||
//       this.PAGINATION.DEFAULT_LIMIT > this.PAGINATION.MAX_LIMIT
//     ) {
//       errors.push("PAGINATION_DEFAULT_LIMIT must be between 1 and MAX_LIMIT");
//     }

//     if (this.PAGINATION.MAX_LIMIT <= 0) {
//       errors.push("PAGINATION_MAX_LIMIT must be greater than 0");
//     }

//     // Validate security configuration
//     if (this.SECURITY.BCRYPT_ROUNDS < 10 || this.SECURITY.BCRYPT_ROUNDS > 15) {
//       errors.push(
//         "BCRYPT_ROUNDS should be between 10 and 15 for security and performance",
//       );
//     }

//     if (errors.length > 0) {
//       throw new Error(`Configuration validation failed:\n${errors.join("\n")}`);
//     }
//   }

//   /**
//    * Get configuration for a specific feature
//    */
//   static getFeatureConfig(feature: keyof typeof ConfigManager): any {
//     return (ConfigManager as any)[feature];
//   }

//   /**
//    * Log current configuration (excluding sensitive data)
//    */
//   static logConfiguration(): void {
//     const safeConfig = {
//       DATABASE: {
//         MAX_CONNECTIONS: this.DATABASE.MAX_CONNECTIONS,
//         QUERY_TIMEOUT: this.DATABASE.QUERY_TIMEOUT,
//         CONNECTION_TIMEOUT: this.DATABASE.CONNECTION_TIMEOUT,
//         LOG_QUERIES: this.DATABASE.LOG_QUERIES,
//       },
//       AUTH: {
//         JWT_EXPIRY: this.AUTH.JWT_EXPIRY,
//         REFRESH_TOKEN_EXPIRY: this.AUTH.REFRESH_TOKEN_EXPIRY,
//         API_KEY_PREFIX: this.AUTH.API_KEY_PREFIX,
//         MAX_LOGIN_ATTEMPTS: this.AUTH.MAX_LOGIN_ATTEMPTS,
//         LOCKOUT_DURATION: this.AUTH.LOCKOUT_DURATION,
//       },
//       RATE_LIMITING: this.RATE_LIMITING,
//       FILE_UPLOAD: this.FILE_UPLOAD,
//       PAGINATION: this.PAGINATION,
//       SECURITY: {
//         BCRYPT_ROUNDS: this.SECURITY.BCRYPT_ROUNDS,
//         SESSION_TIMEOUT: this.SECURITY.SESSION_TIMEOUT,
//         CSRF_TOKEN_LENGTH: this.SECURITY.CSRF_TOKEN_LENGTH,
//         API_KEY_LENGTH: this.SECURITY.API_KEY_LENGTH,
//       },
//       EXTERNAL_SERVICES: this.EXTERNAL_SERVICES,
//       MONITORING: this.MONITORING,
//       ENVIRONMENT: this.ENVIRONMENT,
//       VALIDATION: this.VALIDATION,
//     };

//     console.log(
//       "Application Configuration:",
//       JSON.stringify(safeConfig, null, 2),
//     );
//   }
// }

// /**
//  * Secrets management using Encore's secret system
//  */
// export class SecretManager {
//   // Define all secrets used in the application
//   static readonly JWT_SECRET = secret("JWT_SECRET");
//   static readonly DATABASE_URL = secret("DATABASE_URL");
//   static readonly EXTERNAL_API_KEY = secret("EXTERNAL_API_KEY");
//   static readonly ENCRYPTION_KEY = secret("ENCRYPTION_KEY");
//   static readonly WEBHOOK_SECRET = secret("WEBHOOK_SECRET");

//   /**
//    * Get a secret value with validation
//    */
//   static getSecret(secretGetter: () => string, secretName: string): string {
//     try {
//       const value = secretGetter();
//       if (!value || value.trim() === "") {
//         throw APIError.internal(`Secret ${secretName} is not configured`);
//       }
//       return value;
//     } catch (error) {
//       throw APIError.internal(
//         `Failed to retrieve secret ${secretName}: ${error}`,
//       );
//     }
//   }

//   /**
//    * Validate that all required secrets are available
//    */
//   static validateSecrets(): void {
//     const secretChecks = [
//       { name: "JWT_SECRET", getter: this.JWT_SECRET },
//       { name: "DATABASE_URL", getter: this.DATABASE_URL },
//       // Add other required secrets here
//     ];

//     const errors: string[] = [];

//     for (const { name, getter } of secretChecks) {
//       try {
//         this.getSecret(getter, name);
//       } catch (error) {
//         errors.push(
//           `${name}: ${
//             error instanceof Error ? error.message : "Unknown error"
//           }`,
//         );
//       }
//     }

//     if (errors.length > 0) {
//       throw new Error(`Secret validation failed:\n${errors.join("\n")}`);
//     }
//   }
// }

// /**
//  * Feature flags management
//  */
// export class FeatureFlags {
//   private static flags = new Map<string, boolean>();

//   /**
//    * Initialize feature flags from environment variables
//    */
//   static initialize(): void {
//     // Define feature flags with their default values
//     const defaultFlags = {
//       ENABLE_AUDIT_LOGGING: process.env.FEATURE_AUDIT_LOGGING === "true",
//       ENABLE_RATE_LIMITING: process.env.FEATURE_RATE_LIMITING !== "false", // Enabled by default
//       ENABLE_ADVANCED_VALIDATION:
//         process.env.FEATURE_ADVANCED_VALIDATION === "true",
//       ENABLE_PERFORMANCE_MONITORING:
//         process.env.FEATURE_PERFORMANCE_MONITORING !== "false",
//       ENABLE_EXTERNAL_INTEGRATIONS:
//         process.env.FEATURE_EXTERNAL_INTEGRATIONS === "true",
//       ENABLE_FILE_UPLOADS: process.env.FEATURE_FILE_UPLOADS === "true",
//       ENABLE_EMAIL_NOTIFICATIONS:
//         process.env.FEATURE_EMAIL_NOTIFICATIONS === "true",
//       ENABLE_WEBHOOK_DELIVERY: process.env.FEATURE_WEBHOOK_DELIVERY === "true",
//     };

//     for (const [flag, value] of Object.entries(defaultFlags)) {
//       this.flags.set(flag, value);
//     }
//   }

//   /**
//    * Check if a feature flag is enabled
//    */
//   static isEnabled(flag: string): boolean {
//     return this.flags.get(flag) || false;
//   }

//   /**
//    * Set a feature flag value (useful for testing)
//    */
//   static setFlag(flag: string, value: boolean): void {
//     this.flags.set(flag, value);
//   }

//   /**
//    * Get all feature flags
//    */
//   static getAllFlags(): Record<string, boolean> {
//     return Object.fromEntries(this.flags);
//   }

//   /**
//    * Reset all flags to their defaults
//    */
//   static reset(): void {
//     this.flags.clear();
//     this.initialize();
//   }
// }

// /**
//  * Application startup configuration
//  */
// export class AppConfig {
//   /**
//    * Initialize all configuration systems
//    */
//   static async initialize(): Promise<void> {
//     console.log("Initializing application configuration...");

//     try {
//       // Validate environment configuration
//       ConfigManager.validateConfiguration();
//       console.log("✓ Configuration validation passed");

//       // Validate secrets
//       SecretManager.validateSecrets();
//       console.log("✓ Secret validation passed");

//       // Initialize feature flags
//       FeatureFlags.initialize();
//       console.log("✓ Feature flags initialized");

//       // Log configuration in development
//       if (ConfigManager.ENVIRONMENT.IS_DEVELOPMENT) {
//         ConfigManager.logConfiguration();
//         console.log("✓ Configuration logged");
//       }

//       console.log("Application configuration initialized successfully");
//     } catch (error) {
//       console.error("Failed to initialize application configuration:", error);
//       throw error;
//     }
//   }

//   /**
//    * Get environment-specific database configuration
//    */
//   static getDatabaseConfig() {
//     return {
//       connectionString: SecretManager.getSecret(
//         SecretManager.DATABASE_URL,
//         "DATABASE_URL",
//       ),
//       maxConnections: ConfigManager.DATABASE.MAX_CONNECTIONS,
//       queryTimeout: ConfigManager.DATABASE.QUERY_TIMEOUT,
//       connectionTimeout: ConfigManager.DATABASE.CONNECTION_TIMEOUT,
//       logQueries: ConfigManager.DATABASE.LOG_QUERIES,
//     };
//   }

//   /**
//    * Get environment-specific authentication configuration
//    */
//   static getAuthConfig() {
//     return {
//       jwtSecret: SecretManager.getSecret(
//         SecretManager.JWT_SECRET,
//         "JWT_SECRET",
//       ),
//       jwtExpiry: ConfigManager.AUTH.JWT_EXPIRY,
//       refreshTokenExpiry: ConfigManager.AUTH.REFRESH_TOKEN_EXPIRY,
//       apiKeyPrefix: ConfigManager.AUTH.API_KEY_PREFIX,
//       passwordResetExpiry: ConfigManager.AUTH.PASSWORD_RESET_EXPIRY,
//       maxLoginAttempts: ConfigManager.AUTH.MAX_LOGIN_ATTEMPTS,
//       lockoutDuration: ConfigManager.AUTH.LOCKOUT_DURATION,
//     };
//   }
// }
