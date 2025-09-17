/**
 * Simplified Conversation State Manager
 * Replaces XState with lightweight state tracking optimized for LLM streaming
 */

import log from 'encore.dev/log';

export interface ConversationContext {
  sessionId: string;
  userId: string;
  tenantId: string;
  
  // Intent tracking
  currentIntent?: string;
  intentConfidence: number;
  previousIntents: Array<{ intent: string; confidence: number; timestamp: string }>;
  
  // Conversation flow
  conversationPhase: ConversationPhase;
  workflowRequirements: Record<string, any>;
  extractedEntities: Record<string, any>;
  
  // Message history for context
  messageHistory: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
    intent?: string;
  }>;
  
  // Progress tracking
  completionStatus: {
    requirementsGathered: boolean;
    workflowDesigned: boolean;
    reviewCompleted: boolean;
    deploymentReady: boolean;
  };
  
  // Metadata
  createdAt: string;
  lastActivity: string;
  messageCount: number;
}

export type ConversationPhase = 
  | 'initial'           // Starting conversation
  | 'understanding'     // Understanding user needs
  | 'requirements'      // Gathering requirements
  | 'design'           // Designing solution
  | 'review'           // Reviewing with user
  | 'deployment'       // Ready for deployment
  | 'completed'        // Task completed
  | 'conversational';  // General conversation

export interface ConversationUpdate {
  intent?: string;
  intentConfidence?: number;
  entities?: Record<string, any>;
  requirements?: Record<string, any>;
  phase?: ConversationPhase;
  message?: {
    role: 'user' | 'assistant';
    content: string;
  };
}

export class ConversationStateManager {
  private contexts = new Map<string, ConversationContext>();
  
  /**
   * Get or create conversation context
   */
  getOrCreateContext(
    sessionId: string,
    userId: string,
    tenantId: string
  ): ConversationContext {
    let context = this.contexts.get(sessionId);
    
    if (!context) {
      context = this.createNewContext(sessionId, userId, tenantId);
      this.contexts.set(sessionId, context);
      
      log.info('Created new conversation context', {
        sessionId,
        userId,
        tenantId,
        phase: context.conversationPhase
      });
    } else {
      // Update last activity
      context.lastActivity = new Date().toISOString();
    }
    
    return context;
  }
  
  /**
   * Update conversation context
   */
  updateContext(sessionId: string, update: ConversationUpdate): ConversationContext {
    const context = this.contexts.get(sessionId);
    if (!context) {
      throw new Error(`Conversation context not found for session: ${sessionId}`);
    }
    
    // Update intent tracking
    if (update.intent && update.intentConfidence !== undefined) {
      if (context.currentIntent !== update.intent) {
        // Store previous intent
        if (context.currentIntent) {
          context.previousIntents.push({
            intent: context.currentIntent,
            confidence: context.intentConfidence,
            timestamp: new Date().toISOString()
          });
        }
        
        context.currentIntent = update.intent;
        context.intentConfidence = update.intentConfidence;
      }
    }
    
    // Update entities
    if (update.entities) {
      context.extractedEntities = {
        ...context.extractedEntities,
        ...update.entities
      };
    }
    
    // Update requirements
    if (update.requirements) {
      context.workflowRequirements = {
        ...context.workflowRequirements,
        ...update.requirements
      };
    }
    
    // Update conversation phase
    if (update.phase) {
      context.conversationPhase = update.phase;
    }
    
    // Add message to history
    if (update.message) {
      context.messageHistory.push({
        ...update.message,
        timestamp: new Date().toISOString(),
        intent: update.intent
      });
      context.messageCount++;
    }
    
    // Update completion status based on phase and data
    this.updateCompletionStatus(context);
    
    context.lastActivity = new Date().toISOString();
    
    log.debug('Updated conversation context', {
      sessionId,
      phase: context.conversationPhase,
      intent: context.currentIntent,
      confidence: context.intentConfidence,
      messageCount: context.messageCount
    });
    
    return context;
  }
  
  /**
   * Determine if LLM streaming should be used
   * This is the key improvement - always use LLM for contextual responses
   */
  shouldUseLLMStreaming(context: ConversationContext): boolean {
    // Always use LLM streaming for workflow-related intents
    const workflowIntents = [
      'create_workflow',
      'modify_workflow', 
      'get_recommendations',
      'analyze_requirements'
    ];
    
    if (context.currentIntent && workflowIntents.includes(context.currentIntent)) {
      return true;
    }
    
    // Use LLM if we have high confidence in any intent
    if (context.intentConfidence > 0.5) {
      return true;
    }
    
    // Use LLM if we have conversation history (contextual conversation)
    if (context.messageHistory.length > 1) {
      return true;
    }
    
    // Use LLM if we have gathered requirements or entities
    if (Object.keys(context.workflowRequirements).length > 0 || 
        Object.keys(context.extractedEntities).length > 0) {
      return true;
    }
    
    // Default to LLM streaming for better user experience
    return true;
  }
  
  /**
   * Get next conversation phase based on current state
   */
  getNextPhase(context: ConversationContext): ConversationPhase {
    const { conversationPhase, currentIntent, completionStatus } = context;
    
    // Workflow-specific phase transitions
    if (currentIntent === 'create_workflow' || currentIntent === 'modify_workflow') {
      if (conversationPhase === 'initial' || conversationPhase === 'understanding') {
        return 'requirements';
      }
      if (conversationPhase === 'requirements' && completionStatus.requirementsGathered) {
        return 'design';
      }
      if (conversationPhase === 'design' && completionStatus.workflowDesigned) {
        return 'review';
      }
      if (conversationPhase === 'review' && completionStatus.reviewCompleted) {
        return 'deployment';
      }
      if (conversationPhase === 'deployment' && completionStatus.deploymentReady) {
        return 'completed';
      }
    }
    
    // Default progression for other intents
    if (conversationPhase === 'initial') {
      return 'understanding';
    }
    
    return 'conversational';
  }
  
  /**
   * Build context for LLM prompt
   */
  buildLLMContext(context: ConversationContext): {
    conversationHistory: string;
    currentPhase: string;
    userRequirements: string;
    extractedEntities: string;
    conversationFlow: string;
  } {
    // Format conversation history
    const recentHistory = context.messageHistory.slice(-10); // Last 10 messages
    const conversationHistory = recentHistory
      .map(msg => `${msg.role.toUpperCase()}: ${msg.content}`)
      .join('\n');
    
    // Format requirements
    const userRequirements = Object.keys(context.workflowRequirements).length > 0
      ? JSON.stringify(context.workflowRequirements, null, 2)
      : 'No specific requirements gathered yet';
    
    // Format entities
    const extractedEntities = Object.keys(context.extractedEntities).length > 0
      ? JSON.stringify(context.extractedEntities, null, 2)
      : 'No entities extracted yet';
    
    // Format conversation flow insights
    const conversationFlow = `
Current Phase: ${context.conversationPhase}
Current Intent: ${context.currentIntent || 'unknown'}
Intent Confidence: ${context.intentConfidence}
Message Count: ${context.messageCount}
Requirements Gathered: ${context.completionStatus.requirementsGathered}
Workflow Designed: ${context.completionStatus.workflowDesigned}
    `.trim();
    
    return {
      conversationHistory,
      currentPhase: context.conversationPhase,
      userRequirements,
      extractedEntities,
      conversationFlow
    };
  }
  
  /**
   * Create new conversation context
   */
  private createNewContext(
    sessionId: string,
    userId: string,
    tenantId: string
  ): ConversationContext {
    const now = new Date().toISOString();
    
    return {
      sessionId,
      userId,
      tenantId,
      intentConfidence: 0,
      previousIntents: [],
      conversationPhase: 'initial',
      workflowRequirements: {},
      extractedEntities: {},
      messageHistory: [],
      completionStatus: {
        requirementsGathered: false,
        workflowDesigned: false,
        reviewCompleted: false,
        deploymentReady: false
      },
      createdAt: now,
      lastActivity: now,
      messageCount: 0
    };
  }
  
  /**
   * Update completion status based on current context
   */
  private updateCompletionStatus(context: ConversationContext): void {
    // Requirements gathered if we have meaningful requirements
    context.completionStatus.requirementsGathered = 
      Object.keys(context.workflowRequirements).length >= 3 ||
      (context.workflowRequirements.description && 
       context.workflowRequirements.workflowType);
    
    // Workflow designed if we're in design phase with requirements
    context.completionStatus.workflowDesigned = 
      context.conversationPhase === 'design' && 
      context.completionStatus.requirementsGathered;
    
    // Review completed if user has approved or provided feedback
    context.completionStatus.reviewCompleted = 
      context.conversationPhase === 'review' &&
      context.messageHistory.some(msg => 
        msg.role === 'user' && 
        (msg.content.toLowerCase().includes('approve') || 
         msg.content.toLowerCase().includes('looks good') ||
         msg.content.toLowerCase().includes('deploy'))
      );
    
    // Deployment ready if review is completed
    context.completionStatus.deploymentReady = context.completionStatus.reviewCompleted;
  }
  
  /**
   * Clean up old contexts
   */
  cleanup(): void {
    const cutoffTime = Date.now() - (30 * 60 * 1000); // 30 minutes ago
    const toRemove: string[] = [];
    
    for (const [sessionId, context] of this.contexts.entries()) {
      const lastActivity = new Date(context.lastActivity).getTime();
      if (lastActivity < cutoffTime) {
        toRemove.push(sessionId);
      }
    }
    
    toRemove.forEach(sessionId => {
      this.contexts.delete(sessionId);
    });
    
    if (toRemove.length > 0) {
      log.info('Cleaned up conversation contexts', { count: toRemove.length });
    }
  }
  
  /**
   * Get context stats
   */
  getStats(): {
    activeContexts: number;
    totalMessages: number;
    phaseDistribution: Record<ConversationPhase, number>;
  } {
    const stats = {
      activeContexts: this.contexts.size,
      totalMessages: 0,
      phaseDistribution: {} as Record<ConversationPhase, number>
    };
    
    for (const context of this.contexts.values()) {
      stats.totalMessages += context.messageCount;
      stats.phaseDistribution[context.conversationPhase] = 
        (stats.phaseDistribution[context.conversationPhase] || 0) + 1;
    }
    
    return stats;
  }
}

// Export singleton instance
let conversationStateManager: ConversationStateManager | null = null;

export function getConversationStateManager(): ConversationStateManager {
  if (!conversationStateManager) {
    conversationStateManager = new ConversationStateManager();
  }
  return conversationStateManager;
}