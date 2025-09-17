#!/usr/bin/env tsx
/**
 * Migration script to move in-memory checkpoints to Redis/PostgreSQL
 * Run this to migrate existing sessions to the new hybrid storage
 */

import { PersistentCheckpointer } from "../core/persistent-checkpointer";
import { hybridCheckpointer } from "../core/hybrid-checkpointer";
import { postgresCheckpointer } from "../core/postgresql-checkpointer";
import log from "encore.dev/log";
import type { RunnableConfig } from "@langchain/core/runnables";

async function migrateCheckpoints() {
  log.info("🚀 Starting checkpoint migration to hybrid storage");
  
  try {
    // Get stats from in-memory checkpointer
    const inMemoryCheckpointer = new PersistentCheckpointer();
    const stats = inMemoryCheckpointer.getStats();
    
    log.info("📊 Found sessions to migrate", {
      totalSessions: stats.totalSessions,
      sessions: stats.sessions,
    });
    
    if (stats.totalSessions === 0) {
      log.info("✅ No sessions to migrate");
      return;
    }
    
    let successCount = 0;
    let errorCount = 0;
    
    // Migrate each session
    for (const sessionId of stats.sessions) {
      try {
        const config: RunnableConfig = {
          configurable: { thread_id: sessionId },
        };
        
        // Get checkpoint from in-memory store
        const checkpoint = await inMemoryCheckpointer.getTuple(config);
        
        if (checkpoint) {
          const [checkpointData, metadata] = checkpoint;
          
          // Save to hybrid store (Redis + PostgreSQL)
          await hybridCheckpointer.put(config, checkpointData, {
            ...metadata,
            migrated: true,
            migratedAt: new Date().toISOString(),
          });
          
          successCount++;
          
          log.info("✅ Migrated session", {
            sessionId,
            hasWorkflowDrafts: !!(checkpointData.channel_values as any)?.workflowDrafts,
            workflowDraftsCount: (checkpointData.channel_values as any)?.workflowDrafts?.length || 0,
          });
        }
      } catch (error) {
        errorCount++;
        log.error("❌ Failed to migrate session", {
          sessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    
    log.info("🎉 Migration completed", {
      totalSessions: stats.totalSessions,
      successCount,
      errorCount,
      successRate: `${((successCount / stats.totalSessions) * 100).toFixed(2)}%`,
    });
    
    // Verify migration
    const hybridStats = await hybridCheckpointer.getStats();
    log.info("📊 Hybrid storage stats after migration", hybridStats);
    
  } catch (error) {
    log.error("❌ Migration failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

// Run migration if executed directly
if (require.main === module) {
  migrateCheckpoints()
    .then(() => {
      log.info("✅ Migration script completed successfully");
      process.exit(0);
    })
    .catch((error) => {
      log.error("❌ Migration script failed", { error });
      process.exit(1);
    });
}