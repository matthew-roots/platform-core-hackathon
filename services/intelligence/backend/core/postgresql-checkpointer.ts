/**
 * PostgreSQL Checkpointer for LangGraph
 * Production-ready persistent checkpointer using PostgreSQL with JSONB
 */

import { BaseCheckpointSaver, Checkpoint, CheckpointMetadata } from "@langchain/langgraph";
import type { RunnableConfig } from "@langchain/core/runnables";
import { prisma } from "@/db/connection";
import log from "encore.dev/log";
import crypto from "crypto";
import { ConversationState } from "./conversation-graph";
import type { LanggraphCheckpoint } from "@/db/client";

/**
 * PostgreSQL-backed checkpointer with JSONB storage and version control
 */
export class PostgreSQLCheckpointer extends BaseCheckpointSaver {
  private prisma = prisma;
  
  constructor() {
    super();
  }


  /**
   * Calculate SHA-256 hash of checkpoint for integrity
   */
  private calculateHash(checkpoint: Checkpoint): string {
    const content = JSON.stringify(checkpoint);
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * Get the latest checkpoint for a thread
   */
  async getTuple(config: RunnableConfig): Promise<[Checkpoint, CheckpointMetadata] | undefined> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      return undefined;
    }

    try {
      const record = await this.prisma.langgraphCheckpoint.findFirst({
        where: { threadId },
        orderBy: { version: 'desc' }
      });

      if (!record) {
        log.debug("No checkpoint found for thread", { threadId });
        return undefined;
      }
      
      const checkpoint = record.checkpoint as Checkpoint;
      const metadata = record.metadata as CheckpointMetadata;
      
      // Verify hash integrity
      const calculatedHash = this.calculateHash(checkpoint);
      if (calculatedHash !== record.hash) {
        log.error("Checkpoint hash mismatch - data may be corrupted", {
          threadId,
          expectedHash: record.hash,
          calculatedHash
        });
      }

      // Extract workflow drafts information for logging
      const state = checkpoint.channel_values as ConversationState;
      log.debug("Retrieved checkpoint from PostgreSQL", { 
        threadId,
        version: record.version,
        hasWorkflowDrafts: !!(state?.workflowDrafts),
        workflowDraftsCount: state?.workflowDrafts?.length || 0,
        messageCount: state?.messages?.length || 0
      });

      return [checkpoint, metadata];
    } catch (error) {
      log.error("Failed to retrieve checkpoint", {
        threadId,
        error: error instanceof Error ? error.message : String(error)
      });
      return undefined;
    }
  }

  /**
   * List checkpoints for a thread with pagination
   */
  async list(
    config: RunnableConfig, 
    limit?: number, 
    before?: string
  ): Promise<Array<[Checkpoint, CheckpointMetadata]>> {
    const threadId = config.configurable?.thread_id;
    if (!threadId) {
      return [];
    }

    try {
      const where: any = { threadId };
      if (before) {
        where.createdAt = { lt: new Date(before) };
      }

      const results = await this.prisma.langgraphCheckpoint.findMany({
        where,
        orderBy: { version: 'desc' },
        take: limit
      });

      return results.map(record => [
        record.checkpoint as Checkpoint,
        record.metadata as CheckpointMetadata
      ]);
    } catch (error) {
      log.error("Failed to list checkpoints", {
        threadId,
        error: error instanceof Error ? error.message : String(error)
      });
      return [];
    }
  }

  /**
   * Save a checkpoint with version control and parent tracking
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

    try {
      // Get the current version for this thread
      const maxVersionRecord = await this.prisma.langgraphCheckpoint.findFirst({
        where: { threadId },
        orderBy: { version: 'desc' },
        select: { version: true, id: true }
      });
      
      const newVersion = (maxVersionRecord?.version || 0) + 1;
      const hash = this.calculateHash(checkpoint);
      const parentId = maxVersionRecord?.id || null;

      // Insert new checkpoint
      const result = await this.prisma.langgraphCheckpoint.create({
        data: {
          threadId,
          checkpoint: checkpoint as any,
          metadata: metadata as any,
          version: newVersion,
          hash,
          parentId
        }
      });

      const checkpointId = result.id;
      
      // Extract state info for logging
      const state = checkpoint.channel_values as ConversationState;
      
      log.info("💾 Saved checkpoint to PostgreSQL", { 
        threadId,
        checkpointId,
        version: newVersion,
        parentId,
        hash: hash.substring(0, 8),
        hasWorkflowDrafts: !!(state?.workflowDrafts),
        workflowDraftsCount: state?.workflowDrafts?.length || 0,
        messageCount: state?.messages?.length || 0,
        currentStep: state?.currentStep
      });

      // Cleanup old checkpoints (keep last 10 versions)
      await this.cleanupOldCheckpoints(threadId, 10);

      return {
        ...config,
        configurable: {
          ...config.configurable,
          checkpoint_id: checkpointId,
          checkpoint_version: newVersion,
        },
      };
    } catch (error) {
      log.error("Failed to save checkpoint", {
        threadId,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Clean up old checkpoints, keeping only the specified number of recent versions
   */
  private async cleanupOldCheckpoints(threadId: string, keepVersions: number): Promise<void> {
    try {
      // Get the max version
      const maxVersionRecord = await this.prisma.langgraphCheckpoint.findFirst({
        where: { threadId },
        orderBy: { version: 'desc' },
        select: { version: true }
      });

      if (maxVersionRecord) {
        const deleteBeforeVersion = maxVersionRecord.version - keepVersions;
        if (deleteBeforeVersion > 0) {
          await this.prisma.langgraphCheckpoint.deleteMany({
            where: {
              threadId,
              version: { lte: deleteBeforeVersion }
            }
          });
        }
      }
    } catch (error) {
      log.warn("Failed to cleanup old checkpoints", {
        threadId,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Get checkpoint by specific version
   */
  async getByVersion(
    threadId: string, 
    version: number
  ): Promise<[Checkpoint, CheckpointMetadata] | undefined> {
    try {
      const record = await this.prisma.langgraphCheckpoint.findFirst({
        where: { threadId, version }
      });

      if (!record) {
        return undefined;
      }

      return [
        record.checkpoint as Checkpoint,
        record.metadata as CheckpointMetadata
      ];
    } catch (error) {
      log.error("Failed to get checkpoint by version", {
        threadId,
        version,
        error: error instanceof Error ? error.message : String(error)
      });
      return undefined;
    }
  }

  /**
   * Get checkpoint history with diffs
   */
  async getHistory(
    threadId: string,
    limit: number = 10
  ): Promise<Array<{
    version: number;
    checkpoint: Checkpoint;
    metadata: CheckpointMetadata;
    createdAt: Date;
    changes?: any;
  }>> {
    try {
      const results = await this.prisma.langgraphCheckpoint.findMany({
        where: { threadId },
        orderBy: { version: 'desc' },
        take: limit
      });

      const history = [];
      for (let i = 0; i < results.length; i++) {
        const record = results[i];
        const checkpoint = record.checkpoint as Checkpoint;
        const metadata = record.metadata as CheckpointMetadata;
        
        const entry: any = {
          version: record.version,
          checkpoint,
          metadata,
          createdAt: record.createdAt,
        };

        // Calculate changes from previous version
        if (i < results.length - 1) {
          const prevCheckpoint = results[i + 1].checkpoint as Checkpoint;
          const prevState = prevCheckpoint.channel_values as ConversationState;
          const currState = checkpoint.channel_values as ConversationState;
          
          entry.changes = {
            messagesAdded: (currState?.messages?.length || 0) - (prevState?.messages?.length || 0),
            workflowDraftsAdded: (currState?.workflowDrafts?.length || 0) - (prevState?.workflowDrafts?.length || 0),
            stepChanged: prevState?.currentStep !== currState?.currentStep,
          };
        }

        history.push(entry);
      }

      return history;
    } catch (error) {
      log.error("Failed to get checkpoint history", {
        threadId,
        error: error instanceof Error ? error.message : String(error)
      });
      return [];
    }
  }

  /**
   * Clear all checkpoints for a thread
   */
  async clearThread(threadId: string): Promise<void> {
    try {
      await this.prisma.langgraphCheckpoint.deleteMany({
        where: { threadId }
      });
      
      log.info("Cleared all checkpoints for thread", { threadId });
    } catch (error) {
      log.error("Failed to clear thread checkpoints", {
        threadId,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Get statistics about stored checkpoints
   */
  async getStats(): Promise<{
    totalThreads: number;
    totalCheckpoints: number;
    avgVersionsPerThread: number;
    oldestCheckpoint: Date | null;
    newestCheckpoint: Date | null;
  }> {
    try {
      const [totalCheckpoints, threadStats, oldest, newest] = await Promise.all([
        this.prisma.langgraphCheckpoint.count(),
        this.prisma.langgraphCheckpoint.groupBy({
          by: ['threadId'],
          _count: true
        }),
        this.prisma.langgraphCheckpoint.findFirst({
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true }
        }),
        this.prisma.langgraphCheckpoint.findFirst({
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true }
        })
      ]);

      const totalThreads = threadStats.length;
      const avgVersionsPerThread = totalThreads > 0 ? totalCheckpoints / totalThreads : 0;

      return {
        totalThreads,
        totalCheckpoints,
        avgVersionsPerThread,
        oldestCheckpoint: oldest?.createdAt || null,
        newestCheckpoint: newest?.createdAt || null,
      };
    } catch (error) {
      log.error("Failed to get checkpoint stats", {
        error: error instanceof Error ? error.message : String(error)
      });
      return {
        totalThreads: 0,
        totalCheckpoints: 0,
        avgVersionsPerThread: 0,
        oldestCheckpoint: null,
        newestCheckpoint: null,
      };
    }
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    await this.prisma.$disconnect();
    log.info("PostgreSQL checkpointer cleaned up");
  }
}

// Export singleton instance
export const postgresCheckpointer = new PostgreSQLCheckpointer();