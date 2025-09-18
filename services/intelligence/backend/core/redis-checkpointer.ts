/**
 * Redis-backed Checkpointer for LangGraph
 * Provides persistent conversation state storage with automatic expiration
 */

import { BaseCheckpointSaver, Checkpoint, CheckpointMetadata } from "@langchain/langgraph";
import type { RunnableConfig } from "@langchain/core/runnables";
import { createClient, RedisClientType } from "redis";
import log from "encore.dev/log";
import { secret } from "encore.dev/config";

// Redis connection configuration
const REDIS_KEY_PREFIX = "checkpoint:";
const REDIS_TTL_SECONDS = 86400; // 24 hours
const redisHostFn = secret("REDIS_HOST");
const redisPortFn = secret("REDIS_PORT");
const redisPasswordFn = secret("REDIS_PASSWORD");
const getSecret = (secretFn: () => string, fallback: string = ''): string => {
  try {
    return secretFn() || fallback;
  } catch (error) {
    log.debug('Secret not available, using fallback', { error: error instanceof Error ? error.message : String(error) });
    return fallback;
  }
};
/**
 * Redis-backed checkpointer for persistent state storage
 */
export class RedisCheckpointer extends BaseCheckpointSaver {
  private client: RedisClientType | null = null;
  private fallbackStore: Map<string, { checkpoint: Checkpoint; metadata: CheckpointMetadata }>;
  private connectionPromise: Promise<void> | null = null;

  constructor() {
    super();
    // Fallback to in-memory if Redis is unavailable
    this.fallbackStore = new Map();
  }

  /**
   * Initialize Redis connection
   */
  private async ensureConnection(): Promise<void> {
    if (this.client?.isReady) {
      return;
    }

    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    this.connectionPromise = this.connect();
    return this.connectionPromise;
  }

  private async connect(): Promise<void> {
    try {
      const redisHost = getSecret(redisHostFn, "localhost");
      const redisPort = getSecret(redisPortFn, "6379");
      const redisPassword = getSecret(redisPasswordFn, undefined);
      // const redisHost = "localhost";
      // const redisPort = "6379";
      // const redisPassword = undefined;

      this.client = createClient({
        url: `redis://${redisHost}:${redisPort}`,
        password: `${redisPassword}`,
        socket: {
          reconnectStrategy: (retries) => {
            if (retries > 3) {
              log.error("Redis connection failed, using in-memory fallback");
              return false;
            }
            return Math.min(retries * 100, 3000);
          }
        }
      });

      this.client.on("error", (err) => {
        log.error("Redis client error", { error: err.message });
      });

      await this.client.connect();
      log.info("Redis checkpointer connected successfully");
    } catch (error) {
      log.error("Failed to connect to Redis, using in-memory fallback", {
        error: error instanceof Error ? error.message : String(error)
      });
      this.client = null;
    }
  }

  /**
   * Get checkpoint from Redis or fallback store
   */
  async getTuple(config: RunnableConfig): Promise<[Checkpoint, CheckpointMetadata] | undefined> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      return undefined;
    }

    try {
      await this.ensureConnection();

      if (this.client?.isReady) {
        const key = `${REDIS_KEY_PREFIX}${threadId}`;
        const data = await this.client.get(key);

        if (data) {
          const parsed = JSON.parse(data);
          log.debug("Retrieved checkpoint from Redis", {
            threadId,
            hasWorkflowDrafts: !!(parsed.checkpoint.channel_values?.workflowDrafts),
            workflowDraftsCount: parsed.checkpoint.channel_values?.workflowDrafts?.length || 0
          });
          return [parsed.checkpoint, parsed.metadata];
        }
      }
    } catch (error) {
      log.error("Error retrieving from Redis, using fallback", {
        error: error instanceof Error ? error.message : String(error)
      });
    }

    // Fallback to in-memory store
    const stored = this.fallbackStore.get(threadId);
    if (stored) {
      log.debug("Retrieved checkpoint from fallback store", { threadId });
      return [stored.checkpoint, stored.metadata];
    }

    log.debug("No checkpoint found", { threadId });
    return undefined;
  }

  /**
   * List checkpoints for a thread
   */
  async list(config: RunnableConfig, limit?: number, before?: string): Promise<Array<[Checkpoint, CheckpointMetadata]>> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      return [];
    }

    const tuple = await this.getTuple(config);
    return tuple ? [tuple] : [];
  }

  /**
   * Store checkpoint in Redis and fallback store
   */
  async put(
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata
  ): Promise<RunnableConfig> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      throw new Error("Thread ID is required for checkpoint storage");
    }

    const data = { checkpoint, metadata };

    // Always store in fallback for reliability
    this.fallbackStore.set(threadId, data);

    try {
      await this.ensureConnection();

      if (this.client?.isReady) {
        const key = `${REDIS_KEY_PREFIX}${threadId}`;
        await this.client.setEx(key, REDIS_TTL_SECONDS, JSON.stringify(data));

        log.debug("Stored checkpoint in Redis", {
          threadId,
          hasWorkflowDrafts: !!(checkpoint.channel_values?.workflowDrafts),
          workflowDraftsCount: checkpoint.channel_values?.workflowDrafts?.length || 0,
          ttl: REDIS_TTL_SECONDS
        });
      } else {
        log.warn("Redis unavailable, stored in fallback only", { threadId });
      }
    } catch (error) {
      log.error("Error storing in Redis, using fallback only", {
        error: error instanceof Error ? error.message : String(error)
      });
    }

    return {
      ...config,
      configurable: {
        ...config.configurable,
        checkpoint_id: checkpoint.id,
      },
    };
  }

  /**
   * Clear all checkpoints (useful for testing)
   */
  async clearAll(): Promise<void> {
    this.fallbackStore.clear();

    try {
      await this.ensureConnection();

      if (this.client?.isReady) {
        const keys = await this.client.keys(`${REDIS_KEY_PREFIX}*`);
        if (keys.length > 0) {
          await this.client.del(keys);
        }
        log.info("Cleared all checkpoints from Redis", { count: keys.length });
      }
    } catch (error) {
      log.error("Error clearing Redis checkpoints", {
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Get statistics about stored checkpoints
   */
  async getStats(): Promise<{
    totalSessions: number;
    redisSessions: number;
    fallbackSessions: number;
    sessions: string[]
  }> {
    let redisSessions = 0;

    try {
      await this.ensureConnection();

      if (this.client?.isReady) {
        const keys = await this.client.keys(`${REDIS_KEY_PREFIX}*`);
        redisSessions = keys.length;
      }
    } catch (error) {
      log.error("Error getting Redis stats", {
        error: error instanceof Error ? error.message : String(error)
      });
    }

    return {
      totalSessions: Math.max(redisSessions, this.fallbackStore.size),
      redisSessions,
      fallbackSessions: this.fallbackStore.size,
      sessions: Array.from(this.fallbackStore.keys()),
    };
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }
}

// Export a singleton instance
export const redisCheckpointer = new RedisCheckpointer();
