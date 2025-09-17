/**
 * Redis Configuration for Intelligence Service
 * Provides Redis connection with fallback to in-memory storage
 */

import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  db: number;
  retryAttempts: number;
  retryDelay: number;
  connectTimeout: number;
  commandTimeout: number;
  maxMemoryUsage: number; // For in-memory fallback
}

// Redis secrets (optional - will fallback to in-memory if not available)
const redisHost = secret("REDIS_HOST");
const redisPort = secret("REDIS_PORT");
const redisPassword = secret("REDIS_PASSWORD");

const environment = appMeta().environment;

export function getRedisConfig(): RedisConfig {
  try {
    return {
      host: redisHost() || "localhost",
      port: parseInt(redisPort() || "6379"),
      password: redisPassword() || undefined,
      db: 0,
      retryAttempts: 3,
      retryDelay: 1000,
      connectTimeout: 5000,
      commandTimeout: 3000,
      maxMemoryUsage: 100 * 1024 * 1024, // 100MB for in-memory fallback
    };
  } catch (error) {
    log.warn("Redis configuration not available, will use in-memory fallback", {
      error: error instanceof Error ? error.message : String(error),
      environment: environment.type,
    });
    
    return {
      host: "localhost",
      port: 6379,
      db: 0,
      retryAttempts: 0, // Don't retry if config is missing
      retryDelay: 0,
      connectTimeout: 1000,
      commandTimeout: 1000,
      maxMemoryUsage: 50 * 1024 * 1024, // 50MB for in-memory fallback
    };
  }
}

export const REDIS_KEYS = {
  SESSION: (sessionId: string) => `intelligence:session:${sessionId}`,
  METRICS: "intelligence:metrics",
  HEALTH: "intelligence:health",
  CAPABILITY_CACHE: "intelligence:capabilities",
} as const;