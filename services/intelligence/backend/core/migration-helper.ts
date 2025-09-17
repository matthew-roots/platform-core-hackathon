/**
 * Migration Helper
 * Utilities to migrate from in-memory to PostgreSQL-based state management
 */

import log from "encore.dev/log";
import { prisma } from "@/db/connection";
import { persistentCheckpointer } from "./persistent-checkpointer";
import { postgresCheckpointer } from "./postgresql-checkpointer";
import { ConversationState } from "./conversation-graph";
import type { RunnableConfig } from "@langchain/core/runnables";

/**
 * Migration options
 */
export interface MigrationOptions {
  batchSize: number;
  preserveInMemory: boolean;
  validateMigration: boolean;
  dryRun: boolean;
}

/**
 * Migration result
 */
export interface MigrationResult {
  success: boolean;
  migratedSessions: number;
  failedSessions: string[];
  errors: string[];
  duration: number;
}

/**
 * Helper class for migrating from in-memory to PostgreSQL checkpointer
 */
export class MigrationHelper {
  private defaultOptions: MigrationOptions = {
    batchSize: 10,
    preserveInMemory: true,
    validateMigration: true,
    dryRun: false,
  };

  /**
   * Migrate all sessions from in-memory to PostgreSQL
   */
  async migrateAllSessions(options?: Partial<MigrationOptions>): Promise<MigrationResult> {
    const opts = { ...this.defaultOptions, ...options };
    const startTime = Date.now();
    const result: MigrationResult = {
      success: true,
      migratedSessions: 0,
      failedSessions: [],
      errors: [],
      duration: 0,
    };

    try {
      log.info("🚀 Starting migration from in-memory to PostgreSQL", {
        options: opts,
      });

      // Get all sessions from in-memory checkpointer
      const stats = persistentCheckpointer.getStats();
      const sessions = stats.sessions;

      log.info(`Found ${sessions.length} sessions to migrate`);

      // Process in batches
      for (let i = 0; i < sessions.length; i += opts.batchSize) {
        const batch = sessions.slice(i, i + opts.batchSize);
        
        log.info(`Processing batch ${Math.floor(i / opts.batchSize) + 1}`, {
          batchSize: batch.length,
          progress: `${i + batch.length}/${sessions.length}`,
        });

        await Promise.all(
          batch.map(async (sessionId) => {
            try {
              await this.migrateSession(sessionId, opts);
              result.migratedSessions++;
            } catch (error) {
              result.failedSessions.push(sessionId);
              result.errors.push(
                `Session ${sessionId}: ${error instanceof Error ? error.message : String(error)}`
              );
              result.success = false;
            }
          })
        );
      }

      result.duration = Date.now() - startTime;

      log.info("✅ Migration completed", {
        success: result.success,
        migratedSessions: result.migratedSessions,
        failedSessions: result.failedSessions.length,
        duration: `${result.duration}ms`,
      });

      return result;
    } catch (error) {
      log.error("Migration failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      
      result.success = false;
      result.errors.push(error instanceof Error ? error.message : String(error));
      result.duration = Date.now() - startTime;
      
      return result;
    }
  }

  /**
   * Migrate a single session
   */
  private async migrateSession(
    sessionId: string,
    options: MigrationOptions
  ): Promise<void> {
    try {
      // Get checkpoint from in-memory store
      const config: RunnableConfig = {
        configurable: {
          thread_id: sessionId,
        },
      };

      const checkpoint = await persistentCheckpointer.getTuple(config);
      
      if (!checkpoint) {
        log.warn("No checkpoint found for session", { sessionId });
        return;
      }

      const [checkpointData, metadata] = checkpoint;
      const state = checkpointData.channel_values as ConversationState;

      log.debug("Migrating session", {
        sessionId,
        messageCount: state?.messages?.length || 0,
        workflowDrafts: state?.workflowDrafts?.length || 0,
      });

      if (!options.dryRun) {
        // Save to PostgreSQL
        const enrichedConfig: RunnableConfig = {
          configurable: {
            thread_id: sessionId,
            user_id: state?.userId || 'unknown',
            tenant_id: state?.tenantId || 'unknown',
          },
        };

        await postgresCheckpointer.put(
          enrichedConfig,
          checkpointData,
          {
            ...metadata,
            migrated_from: 'in-memory',
            migration_timestamp: new Date().toISOString(),
          }
        );
      }

      // Validate migration if requested
      if (options.validateMigration && !options.dryRun) {
        const postgresCheckpoint = await postgresCheckpointer.getTuple(config);
        
        if (!postgresCheckpoint) {
          throw new Error("Failed to retrieve migrated checkpoint");
        }

        const [migratedData] = postgresCheckpoint;
        const migratedState = migratedData.channel_values as ConversationState;

        // Basic validation
        if (state?.messages?.length !== migratedState?.messages?.length) {
          throw new Error("Message count mismatch after migration");
        }

        if (state?.workflowDrafts?.length !== migratedState?.workflowDrafts?.length) {
          throw new Error("Workflow drafts count mismatch after migration");
        }
      }

      // Clear from in-memory if not preserving
      if (!options.preserveInMemory && !options.dryRun) {
        // Note: persistentCheckpointer doesn't have a delete method,
        // so we'll need to implement one if needed
        log.debug("Would clear session from in-memory", { sessionId });
      }

      log.debug("Session migrated successfully", { sessionId });
    } catch (error) {
      log.error("Failed to migrate session", {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Verify migration integrity
   */
  async verifyMigration(): Promise<{
    valid: boolean;
    issues: string[];
  }> {
    const issues: string[] = [];

    try {
      // Get stats from both stores
      const inMemoryStats = persistentCheckpointer.getStats();
      const postgresStats = await postgresCheckpointer.getStats();

      log.info("Verifying migration", {
        inMemorySessions: inMemoryStats.totalSessions,
        postgresSessions: postgresStats.totalThreads,
      });

      // Check each session
      for (const sessionId of inMemoryStats.sessions) {
        const config: RunnableConfig = {
          configurable: {
            thread_id: sessionId,
          },
        };

        const inMemoryCheckpoint = await persistentCheckpointer.getTuple(config);
        const postgresCheckpoint = await postgresCheckpointer.getTuple(config);

        if (!postgresCheckpoint) {
          issues.push(`Session ${sessionId} not found in PostgreSQL`);
          continue;
        }

        if (!inMemoryCheckpoint) {
          continue; // Might have been cleared
        }

        const [inMemoryData] = inMemoryCheckpoint;
        const [postgresData] = postgresCheckpoint;

        const inMemoryState = inMemoryData.channel_values as ConversationState;
        const postgresState = postgresData.channel_values as ConversationState;

        // Verify key fields
        if (inMemoryState?.messages?.length !== postgresState?.messages?.length) {
          issues.push(`Session ${sessionId}: Message count mismatch`);
        }

        if (inMemoryState?.workflowDrafts?.length !== postgresState?.workflowDrafts?.length) {
          issues.push(`Session ${sessionId}: Workflow drafts mismatch`);
        }

        if (inMemoryState?.currentStep !== postgresState?.currentStep) {
          issues.push(`Session ${sessionId}: Current step mismatch`);
        }
      }

      const valid = issues.length === 0;

      log.info("Migration verification completed", {
        valid,
        issueCount: issues.length,
      });

      return { valid, issues };
    } catch (error) {
      log.error("Migration verification failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      
      issues.push(`Verification error: ${error instanceof Error ? error.message : String(error)}`);
      return { valid: false, issues };
    }
  }

  /**
   * Create backup of current in-memory state
   */
  async createBackup(filePath?: string): Promise<string> {
    const backupPath = filePath || `/tmp/checkpoint_backup_${Date.now()}.json`;
    
    try {
      const stats = persistentCheckpointer.getStats();
      const backup: any = {
        timestamp: new Date().toISOString(),
        sessionCount: stats.totalSessions,
        sessions: {},
      };

      for (const sessionId of stats.sessions) {
        const config: RunnableConfig = {
          configurable: {
            thread_id: sessionId,
          },
        };

        const checkpoint = await persistentCheckpointer.getTuple(config);
        if (checkpoint) {
          backup.sessions[sessionId] = {
            checkpoint: checkpoint[0],
            metadata: checkpoint[1],
          };
        }
      }

      // Write to file
      const fs = await import('fs/promises');
      await fs.writeFile(backupPath, JSON.stringify(backup, null, 2));

      log.info("Backup created", {
        path: backupPath,
        sessions: stats.totalSessions,
      });

      return backupPath;
    } catch (error) {
      log.error("Failed to create backup", {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Restore from backup
   */
  async restoreFromBackup(backupPath: string): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const backupData = await fs.readFile(backupPath, 'utf-8');
      const backup = JSON.parse(backupData);

      log.info("Restoring from backup", {
        path: backupPath,
        timestamp: backup.timestamp,
        sessions: Object.keys(backup.sessions).length,
      });

      for (const [sessionId, data] of Object.entries(backup.sessions)) {
        const sessionData = data as any;
        const state = sessionData.checkpoint.channel_values as ConversationState;
        
        const config: RunnableConfig = {
          configurable: {
            thread_id: sessionId,
            user_id: state?.userId || 'unknown',
            tenant_id: state?.tenantId || 'unknown',
          },
        };

        await postgresCheckpointer.put(
          config,
          sessionData.checkpoint,
          {
            ...sessionData.metadata,
            restored_from: backupPath,
            restore_timestamp: new Date().toISOString(),
          }
        );
      }

      log.info("Restore completed successfully");
    } catch (error) {
      log.error("Failed to restore from backup", {
        path: backupPath,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get migration status
   */
  async getMigrationStatus(): Promise<{
    inMemorySessions: number;
    postgresSessions: number;
    migrationProgress: number;
    unmigrated: string[];
  }> {
    const inMemoryStats = persistentCheckpointer.getStats();
    const postgresStats = await postgresCheckpointer.getStats();
    
    const unmigrated: string[] = [];
    
    for (const sessionId of inMemoryStats.sessions) {
      const config: RunnableConfig = {
        configurable: {
          thread_id: sessionId,
        },
      };
      
      const postgresCheckpoint = await postgresCheckpointer.getTuple(config);
      if (!postgresCheckpoint) {
        unmigrated.push(sessionId);
      }
    }
    
    const migrationProgress = inMemoryStats.totalSessions > 0
      ? ((inMemoryStats.totalSessions - unmigrated.length) / inMemoryStats.totalSessions) * 100
      : 100;
    
    return {
      inMemorySessions: inMemoryStats.totalSessions,
      postgresSessions: postgresStats.totalThreads,
      migrationProgress,
      unmigrated,
    };
  }
}

// Export singleton instance
export const migrationHelper = new MigrationHelper();