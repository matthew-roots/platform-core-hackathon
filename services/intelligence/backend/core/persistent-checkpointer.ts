/**
 * Persistent Checkpointer for LangGraph
 * Maintains conversation state across WebSocket connections
 */

import { BaseCheckpointSaver, Checkpoint, CheckpointMetadata } from "@langchain/langgraph";
import type { RunnableConfig } from "@langchain/core/runnables";
import log from "encore.dev/log";

/**
 * In-memory session store that persists across WebSocket connections
 * In production, this should be replaced with Redis or a database
 */
const globalSessionStore = new Map<string, {
  checkpoint: Checkpoint;
  metadata: CheckpointMetadata;
}>();

/**
 * Persistent checkpointer that maintains state across connections
 */
export class PersistentCheckpointer extends BaseCheckpointSaver {
  private sessionStore: Map<string, {
    checkpoint: Checkpoint;
    metadata: CheckpointMetadata;
  }>;

  constructor() {
    super();
    // Use the global store to persist across instances
    this.sessionStore = globalSessionStore;
  }

  async getTuple(config: RunnableConfig): Promise<[Checkpoint, CheckpointMetadata] | undefined> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      return undefined;
    }

    const stored = this.sessionStore.get(threadId);
    if (!stored) {
      log.debug("No checkpoint found for thread", { threadId });
      return undefined;
    }

    log.debug("Retrieved checkpoint for thread", { 
      threadId,
      hasWorkflowDrafts: !!(stored.checkpoint.channel_values?.workflowDrafts),
      workflowDraftsCount: stored.checkpoint.channel_values?.workflowDrafts?.length || 0
    });

    return [stored.checkpoint, stored.metadata];
  }

  async list(config: RunnableConfig, limit?: number, before?: string): Promise<Array<[Checkpoint, CheckpointMetadata]>> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      return [];
    }

    const stored = this.sessionStore.get(threadId);
    if (!stored) {
      return [];
    }

    // Return single checkpoint for the thread
    return [[stored.checkpoint, stored.metadata]];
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

    // Store the checkpoint
    this.sessionStore.set(threadId, { checkpoint, metadata });

    log.debug("Stored checkpoint for thread", { 
      threadId,
      hasWorkflowDrafts: !!(checkpoint.channel_values?.workflowDrafts),
      workflowDraftsCount: checkpoint.channel_values?.workflowDrafts?.length || 0,
      totalCheckpoints: this.sessionStore.size
    });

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
  clearAll(): void {
    this.sessionStore.clear();
    log.info("Cleared all checkpoints");
  }

  /**
   * Get statistics about stored checkpoints
   */
  getStats(): { totalSessions: number; sessions: string[] } {
    return {
      totalSessions: this.sessionStore.size,
      sessions: Array.from(this.sessionStore.keys()),
    };
  }
}

// Export a singleton instance
export const persistentCheckpointer = new PersistentCheckpointer();