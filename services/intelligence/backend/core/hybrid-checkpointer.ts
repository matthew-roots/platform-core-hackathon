/**
 * Hybrid Checkpointer for LangGraph
 * Combines Redis for fast access with PostgreSQL for durability
 */

import { BaseCheckpointSaver, Checkpoint, CheckpointMetadata } from "@langchain/langgraph";
import type { RunnableConfig } from "@langchain/core/runnables";
import { postgresCheckpointer } from "./postgresql-checkpointer";
import { redisCheckpointer } from "./redis-checkpointer";
import log from "encore.dev/log";
import { ConversationState } from "./conversation-graph";

/**
 * Hybrid checkpointer that uses Redis for speed and PostgreSQL for durability
 */
export class HybridCheckpointer extends BaseCheckpointSaver {
  private redis = redisCheckpointer;
  private postgres = postgresCheckpointer;
  private saveToPostgresInterval = 5000; // Save to PostgreSQL every 5 seconds
  private pendingSaves = new Map<string, NodeJS.Timeout>();
  
  constructor() {
    super();
  }

  async getTuple(config: RunnableConfig): Promise<[Checkpoint, CheckpointMetadata] | undefined> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      return undefined;
    }

    try {
      // Try Redis first (fast)
      const redisResult = await this.redis.getTuple(config);
      if (redisResult) {
        log.debug("✅ Checkpoint retrieved from Redis", { threadId });
        return redisResult;
      }

      // Fallback to PostgreSQL (durable)
      const pgResult = await this.postgres.getTuple(config);
      if (pgResult) {
        log.debug("✅ Checkpoint retrieved from PostgreSQL", { threadId });
        
        // Warm up Redis cache
        await this.redis.put(config, pgResult[0], pgResult[1]);
        
        return pgResult;
      }

      return undefined;
    } catch (error) {
      log.error("Failed to get checkpoint from hybrid store", {
        threadId,
        error: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }

  async list(
    config: RunnableConfig,
    limit?: number,
    before?: string
  ): Promise<Array<[Checkpoint, CheckpointMetadata]>> {
    // Use PostgreSQL for listing (has full history)
    return this.postgres.list(config, limit, before);
  }

  async put(
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata
  ): Promise<RunnableConfig> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      throw new Error("Thread ID is required for checkpoint storage");
    }

    try {
      // Save to Redis immediately (fast)
      const redisConfig = await this.redis.put(config, checkpoint, metadata);
      
      const state = checkpoint.channel_values as ConversationState;
      log.debug("💾 Checkpoint saved to Redis", {
        threadId,
        hasWorkflowDrafts: !!(state?.workflowDrafts),
        workflowDraftsCount: state?.workflowDrafts?.length || 0,
      });

      // Schedule PostgreSQL save (debounced)
      this.schedulePostgresSave(threadId, config, checkpoint, metadata);

      return redisConfig;
    } catch (error) {
      log.error("Failed to save checkpoint to hybrid store", {
        threadId,
        error: error instanceof Error ? error.message : String(error),
      });
      
      // Try to save directly to PostgreSQL if Redis fails
      return this.postgres.put(config, checkpoint, metadata);
    }
  }

  private schedulePostgresSave(
    threadId: string,
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata
  ): void {
    // Clear existing timer if any
    if (this.pendingSaves.has(threadId)) {
      clearTimeout(this.pendingSaves.get(threadId)!);
    }

    // Schedule new save
    const timer = setTimeout(async () => {
      try {
        await this.postgres.put(config, checkpoint, metadata);
        
        const state = checkpoint.channel_values as ConversationState;
        log.info("✅ Checkpoint persisted to PostgreSQL", {
          threadId,
          workflowDraftsCount: state?.workflowDrafts?.length || 0,
        });
      } catch (error) {
        log.error("Failed to persist checkpoint to PostgreSQL", {
          threadId,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        this.pendingSaves.delete(threadId);
      }
    }, this.saveToPostgresInterval);

    this.pendingSaves.set(threadId, timer);
  }

  async forceSave(threadId: string): Promise<void> {
    // Clear pending timer
    if (this.pendingSaves.has(threadId)) {
      clearTimeout(this.pendingSaves.get(threadId)!);
      this.pendingSaves.delete(threadId);
    }

    // Get from Redis and save to PostgreSQL
    const config: RunnableConfig = {
      configurable: { thread_id: threadId },
    };
    
    const tuple = await this.redis.getTuple(config);
    if (tuple) {
      await this.postgres.put(config, tuple[0], tuple[1]);
      log.info("🔄 Force saved checkpoint to PostgreSQL", { threadId });
    }
  }

  async clearThread(threadId: string): Promise<void> {
    // Clear from both stores
    await Promise.all([
      this.redis.clearThread(threadId),
      this.postgres.clearThread(threadId),
    ]);
    
    // Clear pending saves
    if (this.pendingSaves.has(threadId)) {
      clearTimeout(this.pendingSaves.get(threadId)!);
      this.pendingSaves.delete(threadId);
    }
    
    log.info("🗑️ Cleared thread from hybrid store", { threadId });
  }

  async getStats(): Promise<{
    redis: any;
    postgres: any;
    pendingSaves: number;
  }> {
    const [redisStats, postgresStats] = await Promise.all([
      this.redis.getStats(),
      this.postgres.getStats(),
    ]);

    return {
      redis: redisStats,
      postgres: postgresStats,
      pendingSaves: this.pendingSaves.size,
    };
  }

  async cleanup(): Promise<void> {
    // Save all pending to PostgreSQL
    for (const [threadId] of this.pendingSaves) {
      await this.forceSave(threadId);
    }
    
    // Clear timers
    for (const timer of this.pendingSaves.values()) {
      clearTimeout(timer);
    }
    this.pendingSaves.clear();
    
    // Cleanup both stores
    await Promise.all([
      this.redis.cleanup(),
      this.postgres.cleanup(),
    ]);
    
    log.info("🧹 Hybrid checkpointer cleaned up");
  }
}

// Export singleton instance
export const hybridCheckpointer = new HybridCheckpointer();

// Factory function for creating hybrid checkpointer instances
export function createHybridCheckpointer(): HybridCheckpointer {
  return new HybridCheckpointer();
}