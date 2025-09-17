/**
 * Synchronized State Manager
 * Ensures consistent state updates across streaming operations
 */

import log from "encore.dev/log";
import { ConversationState } from "./conversation-graph";
import { hybridCheckpointer } from "./hybrid-checkpointer";
import { workflowRevisionManager, WorkflowRevision } from "./workflow-revision-manager";
import type { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage } from "@langchain/core/messages";

export interface StateUpdate {
  type: 'message' | 'workflow' | 'metadata' | 'progress' | 'complete';
  data: any;
  timestamp: string;
  source: string;
}

export interface StateSyncOptions {
  saveInterval: number; // milliseconds between saves
  batchUpdates: boolean;
  validateIntegrity: boolean;
}

/**
 * Manages synchronized state updates with PostgreSQL persistence
 */
export class SynchronizedStateManager {
  private pendingUpdates: Map<string, StateUpdate[]> = new Map();
  private saveTimers: Map<string, NodeJS.Timeout> = new Map();
  private stateCache: Map<string, ConversationState> = new Map();
  private updateQueue: Map<string, Promise<void>> = new Map();
  
  private defaultOptions: StateSyncOptions = {
    saveInterval: 2000, // Save every 2 seconds
    batchUpdates: true,
    validateIntegrity: true,
  };

  /**
   * Initialize state for a session
   */
  async initializeState(
    sessionId: string,
    userId: string,
    tenantId: string,
    config: RunnableConfig
  ): Promise<ConversationState> {
    try {
      // Try to load from hybrid store (Redis -> PostgreSQL)
      const checkpoint = await hybridCheckpointer.getTuple(config);
      
      if (checkpoint) {
        const [checkpointData, metadata] = checkpoint;
        const state = checkpointData.channel_values as ConversationState;
        
        // Restore revisions to manager
        if (state.workflowDrafts && state.workflowDrafts.length > 0) {
          workflowRevisionManager.restoreFromState(sessionId, state);
        }
        
        // Cache the state
        this.stateCache.set(sessionId, state);
        
        log.info("📚 Initialized state from PostgreSQL", {
          sessionId,
          messageCount: state.messages?.length || 0,
          workflowDraftsCount: state.workflowDrafts?.length || 0,
          currentStep: state.currentStep,
        });
        
        return state;
      }
      
      // Create new state if not found
      const newState: ConversationState = {
        sessionId,
        userId,
        tenantId,
        messages: [],
        currentStep: "analyzing_intent",
        confidence: 0,
        entities: {},
        requirements: {},
        progress: {
          completionPercentage: 0,
          currentPhase: "initialization",
          remainingTasks: 5,
        },
        metadata: {},
        errorCount: 0,
        retryCount: 0,
        readyToDeploy: false,
      };
      
      // Cache the new state
      this.stateCache.set(sessionId, newState);
      
      // Save initial state to hybrid store
      await this.saveStateToHybridStore(sessionId, newState, config);
      
      log.info("🆕 Created new state", { sessionId });
      
      return newState;
    } catch (error) {
      log.error("Failed to initialize state", {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Queue a state update
   */
  async queueUpdate(
    sessionId: string,
    update: StateUpdate,
    options?: Partial<StateSyncOptions>
  ): Promise<void> {
    const opts = { ...this.defaultOptions, ...options };
    
    // Add to pending updates
    if (!this.pendingUpdates.has(sessionId)) {
      this.pendingUpdates.set(sessionId, []);
    }
    this.pendingUpdates.get(sessionId)!.push(update);
    
    log.debug("📝 Queued state update", {
      sessionId,
      updateType: update.type,
      pendingCount: this.pendingUpdates.get(sessionId)!.length,
    });
    
    // Process updates based on options
    if (opts.batchUpdates) {
      this.scheduleBatchSave(sessionId, opts.saveInterval);
    } else {
      await this.processUpdatesImmediately(sessionId);
    }
  }

  /**
   * Schedule batch save with debouncing
   */
  private scheduleBatchSave(sessionId: string, interval: number): void {
    // Clear existing timer
    if (this.saveTimers.has(sessionId)) {
      clearTimeout(this.saveTimers.get(sessionId)!);
    }
    
    // Set new timer
    const timer = setTimeout(() => {
      this.processBatchUpdates(sessionId);
    }, interval);
    
    this.saveTimers.set(sessionId, timer);
  }

  /**
   * Process batch updates for a session
   */
  private async processBatchUpdates(sessionId: string): Promise<void> {
    const updates = this.pendingUpdates.get(sessionId);
    if (!updates || updates.length === 0) {
      return;
    }
    
    // Clear pending updates
    this.pendingUpdates.set(sessionId, []);
    
    try {
      // Get current state
      let state = this.stateCache.get(sessionId);
      if (!state) {
        log.error("State not found in cache", { sessionId });
        return;
      }
      
      // Apply all updates
      for (const update of updates) {
        state = await this.applyUpdate(state, update);
      }
      
      // Update cache
      this.stateCache.set(sessionId, state);
      
      // Save to PostgreSQL
      const config: RunnableConfig = {
        configurable: {
          thread_id: sessionId,
          user_id: state.userId,
          tenant_id: state.tenantId,
        },
      };
      
      await this.saveStateToHybridStore(sessionId, state, config);
      
      log.info("✅ Batch updates processed", {
        sessionId,
        updateCount: updates.length,
        workflowDrafts: state.workflowDrafts?.length || 0,
      });
    } catch (error) {
      log.error("Failed to process batch updates", {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Process updates immediately
   */
  private async processUpdatesImmediately(sessionId: string): Promise<void> {
    // Ensure sequential processing
    const existingQueue = this.updateQueue.get(sessionId);
    
    const processPromise = (async () => {
      // Wait for existing queue to complete
      if (existingQueue) {
        await existingQueue;
      }
      
      await this.processBatchUpdates(sessionId);
    })();
    
    this.updateQueue.set(sessionId, processPromise);
    await processPromise;
    this.updateQueue.delete(sessionId);
  }

  /**
   * Apply a single update to the state
   */
  private async applyUpdate(
    state: ConversationState,
    update: StateUpdate
  ): Promise<ConversationState> {
    switch (update.type) {
      case 'message':
        return {
          ...state,
          messages: [...(state.messages || []), update.data as BaseMessage],
        };
      
      case 'workflow':
        const workflowData = update.data;
        const revision = workflowRevisionManager.createRevision(
          state.sessionId,
          workflowData.specification,
          workflowData.triggerMessage || '',
          workflowData.metadata || { source: 'refinement' },
          state.workflowDrafts
        );
        
        return {
          ...state,
          workflowSpec: workflowData.specification,
          workflowDrafts: workflowRevisionManager.exportToState(state.sessionId),
          currentWorkflowVersion: revision.version,
        };
      
      case 'metadata':
        return {
          ...state,
          metadata: { ...state.metadata, ...update.data },
        };
      
      case 'progress':
        return {
          ...state,
          progress: update.data,
        };
      
      case 'complete':
        return {
          ...state,
          ...update.data,
          streamComplete: true,
        };
      
      default:
        log.warn("Unknown update type", { type: update.type });
        return state;
    }
  }

  /**
   * Save state to hybrid store (Redis + PostgreSQL)
   */
  private async saveStateToHybridStore(
    sessionId: string,
    state: ConversationState,
    config: RunnableConfig
  ): Promise<void> {
    try {
      const checkpoint = {
        id: `checkpoint_${Date.now()}`,
        channel_values: state,
        channel_versions: {},
        versions_seen: {},
      };
      
      const metadata = {
        source: "synchronized",
        thread_id: sessionId,
        timestamp: new Date().toISOString(),
        workflowDrafts: state.workflowDrafts?.length || 0,
        messages: state.messages?.length || 0,
      };
      
      await hybridCheckpointer.put(config, checkpoint, metadata);
      
      log.debug("💾 State saved to hybrid store", {
        sessionId,
        workflowDrafts: state.workflowDrafts?.length || 0,
        currentStep: state.currentStep,
      });
    } catch (error) {
      log.error("Failed to save state to hybrid store", {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get current state for a session
   */
  getState(sessionId: string): ConversationState | null {
    return this.stateCache.get(sessionId) || null;
  }

  /**
   * Force save current state
   */
  async forceSave(sessionId: string): Promise<void> {
    const state = this.stateCache.get(sessionId);
    if (!state) {
      log.warn("No state to save", { sessionId });
      return;
    }
    
    const config: RunnableConfig = {
      configurable: {
        thread_id: sessionId,
        user_id: state.userId,
        tenant_id: state.tenantId,
      },
    };
    
    await this.saveStateToPostgres(sessionId, state, config);
    
    log.info("🔄 Force saved state", {
      sessionId,
      workflowDrafts: state.workflowDrafts?.length || 0,
    });
  }

  /**
   * Add workflow revision with proper tracking
   */
  async addWorkflowRevision(
    sessionId: string,
    specification: Record<string, any>,
    triggerMessage: string,
    metadata: WorkflowRevision['metadata']
  ): Promise<void> {
    const state = this.stateCache.get(sessionId);
    if (!state) {
      log.error("State not found for workflow revision", { sessionId });
      return;
    }
    
    // Create revision through manager
    const revision = workflowRevisionManager.createRevision(
      sessionId,
      specification,
      triggerMessage,
      metadata,
      state.workflowDrafts
    );
    
    // Update state
    const updatedState: ConversationState = {
      ...state,
      workflowSpec: specification,
      workflowDrafts: workflowRevisionManager.exportToState(sessionId),
      currentWorkflowVersion: revision.version,
    };
    
    // Update cache
    this.stateCache.set(sessionId, updatedState);
    
    // Save immediately for workflow updates
    const config: RunnableConfig = {
      configurable: {
        thread_id: sessionId,
        user_id: state.userId,
        tenant_id: state.tenantId,
      },
    };
    
    await this.saveStateToPostgres(sessionId, updatedState, config);
    
    log.info("📋 Added workflow revision", {
      sessionId,
      version: revision.version,
      changesCount: revision.changes.length,
    });
  }

  /**
   * Clear session data
   */
  async clearSession(sessionId: string): Promise<void> {
    // Clear timers
    if (this.saveTimers.has(sessionId)) {
      clearTimeout(this.saveTimers.get(sessionId)!);
      this.saveTimers.delete(sessionId);
    }
    
    // Clear pending updates
    this.pendingUpdates.delete(sessionId);
    
    // Clear cache
    this.stateCache.delete(sessionId);
    
    // Clear revision manager
    workflowRevisionManager.clearSession(sessionId);
    
    // Clear from hybrid store
    await hybridCheckpointer.clearThread(sessionId);
    
    log.info("🗑️ Cleared session", { sessionId });
  }

  /**
   * Get statistics
   */
  getStats(): {
    activeSessions: number;
    pendingUpdates: number;
    cacheSize: number;
    scheduledSaves: number;
  } {
    let totalPending = 0;
    for (const updates of this.pendingUpdates.values()) {
      totalPending += updates.length;
    }
    
    return {
      activeSessions: this.stateCache.size,
      pendingUpdates: totalPending,
      cacheSize: this.stateCache.size,
      scheduledSaves: this.saveTimers.size,
    };
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    // Clear all timers
    for (const timer of this.saveTimers.values()) {
      clearTimeout(timer);
    }
    this.saveTimers.clear();
    
    // Process any pending updates
    for (const sessionId of this.pendingUpdates.keys()) {
      await this.processBatchUpdates(sessionId);
    }
    
    // Clear caches
    this.pendingUpdates.clear();
    this.stateCache.clear();
    this.updateQueue.clear();
    
    log.info("🧹 Synchronized state manager cleaned up");
  }
}

// Export singleton instance
export const synchronizedStateManager = new SynchronizedStateManager();