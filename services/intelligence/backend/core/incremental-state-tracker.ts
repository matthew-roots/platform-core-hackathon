/**
 * Incremental State Tracker
 * Tracks and saves state changes incrementally to avoid data loss
 */

import log from "encore.dev/log";
import { ConversationState } from "./conversation-graph";
import { hybridCheckpointer } from "./hybrid-checkpointer";
import { workflowRevisionManager } from "./workflow-revision-manager";
import type { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage } from "@langchain/core/messages";

export interface StateChange {
  type: 'message' | 'workflow' | 'step' | 'entity' | 'metadata';
  path: string;
  oldValue?: any;
  newValue: any;
  timestamp: string;
  source: string;
}

export interface SaveStrategy {
  immediate: boolean; // Save immediately for critical changes
  debounceMs: number; // Debounce period for non-critical changes
  batchSize: number; // Max changes to batch before forcing save
}

/**
 * Tracks incremental state changes and saves them efficiently
 */
export class IncrementalStateTracker {
  private changeBuffer = new Map<string, StateChange[]>();
  private saveTimers = new Map<string, NodeJS.Timeout>();
  private stateSnapshots = new Map<string, ConversationState>();
  private saveCounter = new Map<string, number>();
  
  // Save strategies for different change types
  private strategies: Record<StateChange['type'], SaveStrategy> = {
    workflow: { immediate: true, debounceMs: 0, batchSize: 1 },
    message: { immediate: false, debounceMs: 2000, batchSize: 5 },
    step: { immediate: false, debounceMs: 1000, batchSize: 3 },
    entity: { immediate: false, debounceMs: 3000, batchSize: 10 },
    metadata: { immediate: false, debounceMs: 5000, batchSize: 20 },
  };

  /**
   * Track a state change
   */
  async trackChange(
    sessionId: string,
    change: StateChange,
    state: ConversationState,
    config: RunnableConfig
  ): Promise<void> {
    // Add to buffer
    if (!this.changeBuffer.has(sessionId)) {
      this.changeBuffer.set(sessionId, []);
    }
    this.changeBuffer.get(sessionId)!.push(change);
    
    // Update snapshot
    this.stateSnapshots.set(sessionId, state);
    
    // Get strategy for this change type
    const strategy = this.strategies[change.type];
    
    log.debug("📝 Tracked state change", {
      sessionId,
      changeType: change.type,
      path: change.path,
      immediate: strategy.immediate,
      bufferSize: this.changeBuffer.get(sessionId)!.length,
    });
    
    // Handle based on strategy
    if (strategy.immediate) {
      await this.saveImmediately(sessionId, config);
    } else {
      const buffer = this.changeBuffer.get(sessionId)!;
      if (buffer.length >= strategy.batchSize) {
        await this.saveImmediately(sessionId, config);
      } else {
        this.scheduleSave(sessionId, config, strategy.debounceMs);
      }
    }
  }

  /**
   * Save state immediately
   */
  private async saveImmediately(
    sessionId: string,
    config: RunnableConfig
  ): Promise<void> {
    // Clear any pending timer
    if (this.saveTimers.has(sessionId)) {
      clearTimeout(this.saveTimers.get(sessionId)!);
      this.saveTimers.delete(sessionId);
    }
    
    await this.performSave(sessionId, config);
  }

  /**
   * Schedule a debounced save
   */
  private scheduleSave(
    sessionId: string,
    config: RunnableConfig,
    debounceMs: number
  ): void {
    // Clear existing timer
    if (this.saveTimers.has(sessionId)) {
      clearTimeout(this.saveTimers.get(sessionId)!);
    }
    
    // Set new timer
    const timer = setTimeout(async () => {
      await this.performSave(sessionId, config);
      this.saveTimers.delete(sessionId);
    }, debounceMs);
    
    this.saveTimers.set(sessionId, timer);
  }

  /**
   * Perform the actual save
   */
  private async performSave(
    sessionId: string,
    config: RunnableConfig
  ): Promise<void> {
    const state = this.stateSnapshots.get(sessionId);
    const changes = this.changeBuffer.get(sessionId);
    
    if (!state || !changes || changes.length === 0) {
      return;
    }
    
    try {
      // Create checkpoint
      const checkpoint = {
        id: `checkpoint_${Date.now()}`,
        channel_values: state,
        channel_versions: {},
        versions_seen: {},
      };
      
      // Add metadata about changes
      const metadata = {
        source: "incremental",
        thread_id: sessionId,
        timestamp: new Date().toISOString(),
        changeCount: changes.length,
        changeTypes: [...new Set(changes.map(c => c.type))],
        saveNumber: this.incrementSaveCounter(sessionId),
      };
      
      // Save to hybrid store
      await hybridCheckpointer.put(config, checkpoint, metadata);
      
      log.info("💾 Incremental save completed", {
        sessionId,
        changesProcessed: changes.length,
        saveNumber: metadata.saveNumber,
        changeTypes: metadata.changeTypes,
      });
      
      // Clear buffer after successful save
      this.changeBuffer.set(sessionId, []);
    } catch (error) {
      log.error("Failed to perform incremental save", {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
        pendingChanges: changes.length,
      });
      
      // Keep changes in buffer for retry
    }
  }

  /**
   * Track message addition
   */
  async trackMessage(
    sessionId: string,
    message: BaseMessage,
    state: ConversationState,
    config: RunnableConfig
  ): Promise<void> {
    await this.trackChange(
      sessionId,
      {
        type: 'message',
        path: 'messages',
        newValue: message,
        timestamp: new Date().toISOString(),
        source: 'conversation',
      },
      state,
      config
    );
  }

  /**
   * Track workflow update with immediate save
   */
  async trackWorkflow(
    sessionId: string,
    workflowSpec: any,
    triggerMessage: string,
    state: ConversationState,
    config: RunnableConfig
  ): Promise<void> {
    // Create revision through manager
    const revision = workflowRevisionManager.createRevision(
      sessionId,
      workflowSpec,
      triggerMessage,
      { source: 'refinement' },
      state.workflowDrafts
    );
    
    // Update state with new workflow
    const updatedState: ConversationState = {
      ...state,
      workflowSpec,
      workflowDrafts: workflowRevisionManager.exportToState(sessionId),
      currentWorkflowVersion: revision.version,
    };
    
    await this.trackChange(
      sessionId,
      {
        type: 'workflow',
        path: 'workflowSpec',
        oldValue: state.workflowSpec,
        newValue: workflowSpec,
        timestamp: new Date().toISOString(),
        source: 'generation',
      },
      updatedState,
      config
    );
  }

  /**
   * Track step transition
   */
  async trackStepTransition(
    sessionId: string,
    fromStep: string,
    toStep: string,
    state: ConversationState,
    config: RunnableConfig
  ): Promise<void> {
    await this.trackChange(
      sessionId,
      {
        type: 'step',
        path: 'currentStep',
        oldValue: fromStep,
        newValue: toStep,
        timestamp: new Date().toISOString(),
        source: 'workflow',
      },
      { ...state, currentStep: toStep },
      config
    );
  }

  /**
   * Get incremental save statistics
   */
  getStats(sessionId?: string): {
    sessions: number;
    pendingChanges: number;
    pendingSaves: number;
    totalSaves: number;
  } {
    if (sessionId) {
      return {
        sessions: 1,
        pendingChanges: this.changeBuffer.get(sessionId)?.length || 0,
        pendingSaves: this.saveTimers.has(sessionId) ? 1 : 0,
        totalSaves: this.saveCounter.get(sessionId) || 0,
      };
    }
    
    let totalPending = 0;
    let totalSaves = 0;
    
    for (const [sid, changes] of this.changeBuffer) {
      totalPending += changes.length;
      totalSaves += this.saveCounter.get(sid) || 0;
    }
    
    return {
      sessions: this.stateSnapshots.size,
      pendingChanges: totalPending,
      pendingSaves: this.saveTimers.size,
      totalSaves,
    };
  }

  /**
   * Force save all pending changes
   */
  async forceSaveAll(): Promise<void> {
    const sessions = Array.from(this.changeBuffer.keys());
    
    for (const sessionId of sessions) {
      const state = this.stateSnapshots.get(sessionId);
      if (state) {
        const config: RunnableConfig = {
          configurable: {
            thread_id: sessionId,
            user_id: state.userId,
            tenant_id: state.tenantId,
          },
        };
        
        await this.saveImmediately(sessionId, config);
      }
    }
    
    log.info("🔄 Force saved all pending changes", {
      sessionCount: sessions.length,
    });
  }

  /**
   * Clear session data
   */
  clearSession(sessionId: string): void {
    // Clear timer
    if (this.saveTimers.has(sessionId)) {
      clearTimeout(this.saveTimers.get(sessionId)!);
      this.saveTimers.delete(sessionId);
    }
    
    // Clear buffers
    this.changeBuffer.delete(sessionId);
    this.stateSnapshots.delete(sessionId);
    this.saveCounter.delete(sessionId);
    
    log.debug("🗑️ Cleared incremental tracker for session", { sessionId });
  }

  /**
   * Increment save counter
   */
  private incrementSaveCounter(sessionId: string): number {
    const current = this.saveCounter.get(sessionId) || 0;
    const next = current + 1;
    this.saveCounter.set(sessionId, next);
    return next;
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    // Save all pending changes
    await this.forceSaveAll();
    
    // Clear all timers
    for (const timer of this.saveTimers.values()) {
      clearTimeout(timer);
    }
    
    // Clear all data
    this.changeBuffer.clear();
    this.stateSnapshots.clear();
    this.saveTimers.clear();
    this.saveCounter.clear();
    
    log.info("🧹 Incremental state tracker cleaned up");
  }
}

// Export singleton instance
export const incrementalStateTracker = new IncrementalStateTracker();