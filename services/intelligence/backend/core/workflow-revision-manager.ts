/**
 * Workflow Revision Manager
 * Unified manager for workflow versions with proper revision tracking
 */

import log from "encore.dev/log";
import { ConversationState } from "./conversation-graph";
import crypto from "crypto";

export interface WorkflowRevision {
  id: string;
  version: number;
  generatedAt: string;
  triggerMessage: string;
  specification: Record<string, any>;
  changes: string[];
  refinementNotes?: string;
  parentVersion?: number;
  hash: string;
  metadata: {
    source: 'initial' | 'refinement' | 'regeneration';
    llmModel?: string;
    processingTime?: number;
    userIntent?: string;
    confidence?: number;
  };
}

export interface RevisionDiff {
  version: number;
  parentVersion?: number;
  added: string[];
  modified: string[];
  removed: string[];
  summary: string;
}

/**
 * Manager for workflow revisions with comprehensive tracking
 */
export class WorkflowRevisionManager {
  private revisions: Map<string, WorkflowRevision[]> = new Map();
  
  /**
   * Generate a unique ID for a revision
   */
  private generateRevisionId(sessionId: string, version: number): string {
    return `${sessionId}_v${version}_${Date.now()}`;
  }

  /**
   * Calculate hash for workflow specification
   */
  private calculateHash(specification: Record<string, any>): string {
    const content = JSON.stringify(specification, null, 2);
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * Extract meaningful changes between two workflow specifications
   */
  private extractChanges(
    oldSpec: Record<string, any> | null, 
    newSpec: Record<string, any>
  ): string[] {
    const changes: string[] = [];

    if (!oldSpec) {
      changes.push(`Created new workflow: ${newSpec.name || 'Unnamed'}`);
      if (newSpec.states?.length) {
        changes.push(`Added ${newSpec.states.length} states`);
      }
      return changes;
    }

    // Compare workflow name
    if (oldSpec.name !== newSpec.name) {
      changes.push(`Renamed workflow from "${oldSpec.name}" to "${newSpec.name}"`);
    }

    // Compare states
    const oldStates = oldSpec.states || [];
    const newStates = newSpec.states || [];
    
    const oldStateNames = new Set(oldStates.map((s: any) => s.name));
    const newStateNames = new Set(newStates.map((s: any) => s.name));

    // Added states
    for (const stateName of newStateNames) {
      if (!oldStateNames.has(stateName)) {
        const state = newStates.find((s: any) => s.name === stateName);
        changes.push(`Added state: ${stateName} (${state?.type || 'unknown'})`);
      }
    }

    // Removed states
    for (const stateName of oldStateNames) {
      if (!newStateNames.has(stateName)) {
        changes.push(`Removed state: ${stateName}`);
      }
    }

    // Modified states
    for (const stateName of oldStateNames) {
      if (newStateNames.has(stateName)) {
        const oldState = oldStates.find((s: any) => s.name === stateName);
        const newState = newStates.find((s: any) => s.name === stateName);
        
        if (JSON.stringify(oldState) !== JSON.stringify(newState)) {
          const modifications: string[] = [];
          
          // Check specific fields
          if (oldState?.type !== newState?.type) {
            modifications.push(`type changed from ${oldState?.type} to ${newState?.type}`);
          }
          if (oldState?.transition !== newState?.transition) {
            modifications.push('transition modified');
          }
          if (JSON.stringify(oldState?.actionDataFilter) !== JSON.stringify(newState?.actionDataFilter)) {
            modifications.push('action data filter updated');
          }
          
          if (modifications.length > 0) {
            changes.push(`Modified state ${stateName}: ${modifications.join(', ')}`);
          }
        }
      }
    }

    // Compare functions
    const oldFunctions = oldSpec.functions || [];
    const newFunctions = newSpec.functions || [];
    
    if (oldFunctions.length !== newFunctions.length) {
      const diff = newFunctions.length - oldFunctions.length;
      if (diff > 0) {
        changes.push(`Added ${diff} function(s)`);
      } else {
        changes.push(`Removed ${Math.abs(diff)} function(s)`);
      }
    }

    // Compare events
    const oldEvents = oldSpec.events || [];
    const newEvents = newSpec.events || [];
    
    if (oldEvents.length !== newEvents.length) {
      const diff = newEvents.length - oldEvents.length;
      if (diff > 0) {
        changes.push(`Added ${diff} event(s)`);
      } else {
        changes.push(`Removed ${Math.abs(diff)} event(s)`);
      }
    }

    // Compare retries
    if (JSON.stringify(oldSpec.retries) !== JSON.stringify(newSpec.retries)) {
      changes.push('Updated retry configuration');
    }

    // Compare errors
    if (JSON.stringify(oldSpec.errors) !== JSON.stringify(newSpec.errors)) {
      changes.push('Updated error handling');
    }

    return changes;
  }

  /**
   * Create a new workflow revision
   */
  createRevision(
    sessionId: string,
    specification: Record<string, any>,
    triggerMessage: string,
    metadata: WorkflowRevision['metadata'],
    previousRevisions?: WorkflowRevision[]
  ): WorkflowRevision {
    // Get or initialize revisions for this session
    const sessionRevisions = previousRevisions || this.revisions.get(sessionId) || [];
    
    // Determine version number
    const version = sessionRevisions.length + 1;
    
    // Get parent revision if exists
    const parentRevision = sessionRevisions.length > 0 
      ? sessionRevisions[sessionRevisions.length - 1] 
      : null;

    // Extract changes
    const changes = this.extractChanges(
      parentRevision?.specification || null,
      specification
    );

    // Create new revision
    const revision: WorkflowRevision = {
      id: this.generateRevisionId(sessionId, version),
      version,
      generatedAt: new Date().toISOString(),
      triggerMessage: triggerMessage.substring(0, 200), // Limit message length
      specification,
      changes,
      parentVersion: parentRevision?.version,
      hash: this.calculateHash(specification),
      metadata: {
        ...metadata,
        processingTime: metadata.processingTime || 0,
      },
    };

    // Add refinement notes if this is a refinement
    if (metadata.source === 'refinement' && changes.length > 0) {
      revision.refinementNotes = `Refined based on user feedback: ${changes.join('; ')}`;
    }

    // Store revision
    const updatedRevisions = [...sessionRevisions, revision];
    this.revisions.set(sessionId, updatedRevisions);

    log.info("📋 Created workflow revision", {
      sessionId,
      revisionId: revision.id,
      version: revision.version,
      parentVersion: revision.parentVersion,
      changesCount: changes.length,
      source: metadata.source,
      hash: revision.hash.substring(0, 8),
    });

    return revision;
  }

  /**
   * Get all revisions for a session
   */
  getRevisions(sessionId: string): WorkflowRevision[] {
    return this.revisions.get(sessionId) || [];
  }

  /**
   * Get a specific revision by version
   */
  getRevisionByVersion(sessionId: string, version: number): WorkflowRevision | null {
    const revisions = this.getRevisions(sessionId);
    return revisions.find(r => r.version === version) || null;
  }

  /**
   * Get the latest revision
   */
  getLatestRevision(sessionId: string): WorkflowRevision | null {
    const revisions = this.getRevisions(sessionId);
    return revisions.length > 0 ? revisions[revisions.length - 1] : null;
  }

  /**
   * Calculate diff between two revisions
   */
  getDiff(sessionId: string, fromVersion: number, toVersion: number): RevisionDiff | null {
    const fromRevision = this.getRevisionByVersion(sessionId, fromVersion);
    const toRevision = this.getRevisionByVersion(sessionId, toVersion);

    if (!fromRevision || !toRevision) {
      return null;
    }

    const fromSpec = fromRevision.specification;
    const toSpec = toRevision.specification;

    // Calculate detailed diff
    const added: string[] = [];
    const modified: string[] = [];
    const removed: string[] = [];

    // Compare states
    const fromStates = new Set((fromSpec.states || []).map((s: any) => s.name));
    const toStates = new Set((toSpec.states || []).map((s: any) => s.name));

    for (const state of toStates) {
      if (!fromStates.has(state)) {
        added.push(`State: ${state}`);
      }
    }

    for (const state of fromStates) {
      if (!toStates.has(state)) {
        removed.push(`State: ${state}`);
      } else {
        // Check if modified
        const fromState = (fromSpec.states || []).find((s: any) => s.name === state);
        const toState = (toSpec.states || []).find((s: any) => s.name === state);
        if (JSON.stringify(fromState) !== JSON.stringify(toState)) {
          modified.push(`State: ${state}`);
        }
      }
    }

    // Generate summary
    const summary = [
      added.length > 0 ? `Added ${added.length} items` : null,
      modified.length > 0 ? `Modified ${modified.length} items` : null,
      removed.length > 0 ? `Removed ${removed.length} items` : null,
    ].filter(Boolean).join(', ') || 'No changes';

    return {
      version: toVersion,
      parentVersion: fromVersion,
      added,
      modified,
      removed,
      summary,
    };
  }

  /**
   * Restore revisions from conversation state
   */
  restoreFromState(sessionId: string, state: ConversationState): void {
    if (!state.workflowDrafts || state.workflowDrafts.length === 0) {
      return;
    }

    const revisions: WorkflowRevision[] = state.workflowDrafts.map((draft, index) => ({
      id: this.generateRevisionId(sessionId, draft.version),
      version: draft.version,
      generatedAt: draft.generatedAt,
      triggerMessage: draft.triggerMessage,
      specification: draft.specification,
      changes: draft.changes || [],
      refinementNotes: draft.refinementNotes,
      parentVersion: index > 0 ? state.workflowDrafts![index - 1].version : undefined,
      hash: this.calculateHash(draft.specification),
      metadata: {
        source: index === 0 ? 'initial' : 'refinement',
      },
    }));

    this.revisions.set(sessionId, revisions);

    log.info("📚 Restored workflow revisions from state", {
      sessionId,
      revisionCount: revisions.length,
      latestVersion: revisions[revisions.length - 1]?.version,
    });
  }

  /**
   * Export revisions to conversation state format
   */
  exportToState(sessionId: string): ConversationState['workflowDrafts'] {
    const revisions = this.getRevisions(sessionId);
    
    return revisions.map(revision => ({
      version: revision.version,
      generatedAt: revision.generatedAt,
      triggerMessage: revision.triggerMessage,
      specification: revision.specification,
      changes: revision.changes,
      refinementNotes: revision.refinementNotes,
    }));
  }

  /**
   * Clear revisions for a session
   */
  clearSession(sessionId: string): void {
    this.revisions.delete(sessionId);
    log.info("🗑️ Cleared workflow revisions for session", { sessionId });
  }

  /**
   * Get revision statistics
   */
  getStats(): {
    totalSessions: number;
    totalRevisions: number;
    avgRevisionsPerSession: number;
  } {
    const sessions = Array.from(this.revisions.keys());
    const totalRevisions = sessions.reduce(
      (sum, sessionId) => sum + (this.revisions.get(sessionId)?.length || 0),
      0
    );

    return {
      totalSessions: sessions.length,
      totalRevisions,
      avgRevisionsPerSession: sessions.length > 0 
        ? totalRevisions / sessions.length 
        : 0,
    };
  }
}

// Export singleton instance
export const workflowRevisionManager = new WorkflowRevisionManager();