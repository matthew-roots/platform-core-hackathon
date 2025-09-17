/**
 * Context Manager
 * Manages conversation context, memory, and token optimization
 */

import { TokenCounter } from '../utils/token-counter';
import { ResponseCache } from '../utils/response-cache';
import log from 'encore.dev/log';

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  messageId?: string;
  metadata?: Record<string, any>;
}

export interface ConversationContext {
  sessionId: string;
  userId: string;
  tenantId: string;
  messages: ConversationMessage[];
  entities: Record<string, any>;
  intents: Array<{ intent: string; confidence: number; timestamp: string }>;
  workflowSpec?: Record<string, any>;
  requirements: Record<string, any>;
  preferences: Record<string, any>;
  domain?: string;
  state: string;
  metadata: Record<string, any>;
  createdAt: string;
  lastActivity: string;
  tokenUsage: {
    total: number;
    currentSession: number;
    lastOptimization: string;
  };
}

export interface ContextOptimizationResult {
  optimizedMessages: ConversationMessage[];
  summary: string;
  preservedEntities: Record<string, any>;
  removedMessages: number;
  tokenReduction: number;
  confidence: number;
}

export class ContextManager {
  private contexts = new Map<string, ConversationContext>();
  private cache = new ResponseCache<ContextOptimizationResult>();
  private readonly maxTokens: number;
  private readonly maxMessages: number;
  private readonly maxAge: number; // in milliseconds

  constructor(
    maxTokens: number = 50000,
    maxMessages: number = 100,
    maxAgeHours: number = 24
  ) {
    this.maxTokens = maxTokens;
    this.maxMessages = maxMessages;
    this.maxAge = maxAgeHours * 60 * 60 * 1000;
  }

  /**
   * Initialize or retrieve conversation context
   */
  async getContext(
    sessionId: string,
    userId: string,
    tenantId: string,
    domain?: string
  ): Promise<ConversationContext> {
    let context = this.contexts.get(sessionId);

    if (!context) {
      context = this.createNewContext(sessionId, userId, tenantId, domain);
      this.contexts.set(sessionId, context);
      
      log.info('Created new conversation context', {
        sessionId,
        userId,
        tenantId,
        domain,
      });
    } else {
      // Update last activity
      context.lastActivity = new Date().toISOString();
    }

    return context;
  }

  /**
   * Add message to conversation context
   */
  async addMessage(
    sessionId: string,
    message: ConversationMessage
  ): Promise<ConversationContext> {
    const context = this.contexts.get(sessionId);
    if (!context) {
      throw new Error(`Context not found for session: ${sessionId}`);
    }

    // Add timestamp if not provided
    if (!message.timestamp) {
      message.timestamp = new Date().toISOString();
    }

    // Add message ID if not provided
    if (!message.messageId) {
      message.messageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    context.messages.push(message);
    context.lastActivity = new Date().toISOString();

    // Update token usage
    const tokenEstimate = TokenCounter.estimateTokens(message.content);
    context.tokenUsage.currentSession += tokenEstimate.tokens;
    context.tokenUsage.total += tokenEstimate.tokens;

    // Check if optimization is needed
    if (this.needsOptimization(context)) {
      await this.optimizeContext(sessionId);
    }

    log.debug('Added message to context', {
      sessionId,
      messageRole: message.role,
      messageLength: message.content.length,
      totalMessages: context.messages.length,
      tokenUsage: context.tokenUsage.currentSession,
    });

    return context;
  }

  /**
   * Update context entities
   */
  updateEntities(
    sessionId: string,
    entities: Record<string, any>,
    merge: boolean = true
  ): ConversationContext | null {
    const context = this.contexts.get(sessionId);
    if (!context) return null;

    if (merge) {
      context.entities = { ...context.entities, ...entities };
    } else {
      context.entities = entities;
    }

    context.lastActivity = new Date().toISOString();
    return context;
  }

  /**
   * Update context intents
   */
  addIntent(
    sessionId: string,
    intent: string,
    confidence: number
  ): ConversationContext | null {
    const context = this.contexts.get(sessionId);
    if (!context) return null;

    context.intents.push({
      intent,
      confidence,
      timestamp: new Date().toISOString(),
    });

    // Keep only recent intents (last 10)
    if (context.intents.length > 10) {
      context.intents = context.intents.slice(-10);
    }

    context.lastActivity = new Date().toISOString();
    return context;
  }

  /**
   * Update workflow specification
   */
  updateWorkflowSpec(
    sessionId: string,
    workflowSpec: Record<string, any>
  ): ConversationContext | null {
    const context = this.contexts.get(sessionId);
    if (!context) return null;

    context.workflowSpec = workflowSpec;
    context.lastActivity = new Date().toISOString();
    return context;
  }

  /**
   * Update requirements
   */
  updateRequirements(
    sessionId: string,
    requirements: Record<string, any>,
    merge: boolean = true
  ): ConversationContext | null {
    const context = this.contexts.get(sessionId);
    if (!context) return null;

    if (merge) {
      context.requirements = { ...context.requirements, ...requirements };
    } else {
      context.requirements = requirements;
    }

    context.lastActivity = new Date().toISOString();
    return context;
  }

  /**
   * Get optimized messages for LLM input
   */
  async getOptimizedMessages(
    sessionId: string,
    maxTokens?: number,
    includeSystem: boolean = true
  ): Promise<ConversationMessage[]> {
    const context = this.contexts.get(sessionId);
    if (!context) return [];

    const tokenLimit = maxTokens || this.maxTokens;
    let messages = [...context.messages];

    // Add system message if requested
    if (includeSystem && messages[0]?.role !== 'system') {
      const systemMessage: ConversationMessage = {
        role: 'system',
        content: this.generateSystemMessage(context),
        timestamp: new Date().toISOString(),
        messageId: 'system_generated',
      };
      messages = [systemMessage, ...messages];
    }

    // Optimize if needed
    const currentTokens = TokenCounter.estimateConversationTokens(
      messages.map(m => ({ role: m.role, content: m.content }))
    ).tokens;

    if (currentTokens > tokenLimit) {
      const optimized = TokenCounter.optimizeConversationHistory(
        messages.map(m => ({ role: m.role, content: m.content, timestamp: m.timestamp })),
        tokenLimit
      );

      return optimized.map(m => ({
        role: m.role as 'user' | 'assistant' | 'system',
        content: m.content,
        timestamp: m.timestamp || new Date().toISOString(),
      }));
    }

    return messages;
  }

  /**
   * Optimize context by summarizing and removing old messages
   */
  async optimizeContext(sessionId: string): Promise<ContextOptimizationResult | null> {
    const context = this.contexts.get(sessionId);
    if (!context) return null;

    // Check cache first
    const cacheKey = this.cache.generateKey({
      sessionId,
      messageCount: context.messages.length,
      lastMessage: context.messages[context.messages.length - 1]?.content.substring(0, 100),
    });

    const cached = this.cache.get(cacheKey);
    if (cached) {
      log.debug('Using cached context optimization', { sessionId });
      return cached;
    }

    try {
      const startTime = Date.now();
      
      // Separate recent messages (keep last 20) from older ones
      const recentMessages = context.messages.slice(-20);
      const olderMessages = context.messages.slice(0, -20);

      let optimizedMessages = [...recentMessages];
      let summary = '';
      let removedMessages = 0;
      let tokenReduction = 0;

      if (olderMessages.length > 0) {
        // Create summary of older messages
        summary = this.createMessageSummary(olderMessages, context.entities, context.requirements);
        
        // Calculate token reduction
        const oldTokens = TokenCounter.estimateConversationTokens(
          olderMessages.map(m => ({ role: m.role, content: m.content }))
        ).tokens;
        const summaryTokens = TokenCounter.estimateTokens(summary).tokens;
        tokenReduction = oldTokens - summaryTokens;
        removedMessages = olderMessages.length;

        // Add summary as system message
        optimizedMessages.unshift({
          role: 'system',
          content: `Previous conversation summary: ${summary}`,
          timestamp: new Date().toISOString(),
          messageId: 'summary_generated',
          metadata: { type: 'summary', originalMessages: removedMessages },
        });
      }

      const result: ContextOptimizationResult = {
        optimizedMessages,
        summary,
        preservedEntities: { ...context.entities },
        removedMessages,
        tokenReduction,
        confidence: 0.8,
      };

      // Update context
      context.messages = optimizedMessages;
      context.tokenUsage.lastOptimization = new Date().toISOString();
      context.tokenUsage.currentSession -= tokenReduction;

      // Cache the result
      this.cache.set(cacheKey, result, 3600); // Cache for 1 hour

      log.info('Context optimization completed', {
        sessionId,
        removedMessages,
        tokenReduction,
        processingTime: Date.now() - startTime,
      });

      return result;
    } catch (error) {
      log.error('Context optimization failed', { sessionId, error });
      return null;
    }
  }

  /**
   * Create summary of conversation history
   */
  private createMessageSummary(
    messages: ConversationMessage[],
    entities: Record<string, any>,
    requirements: Record<string, any>
  ): string {
    const summaryParts: string[] = [];

    // Summarize key points from messages
    const userMessages = messages.filter(m => m.role === 'user');
    const assistantMessages = messages.filter(m => m.role === 'assistant');

    if (userMessages.length > 0) {
      const userIntents = this.extractKeyIntents(userMessages);
      if (userIntents.length > 0) {
        summaryParts.push(`User discussed: ${userIntents.join(', ')}`);
      }
    }

    if (assistantMessages.length > 0) {
      const assistantActions = this.extractKeyActions(assistantMessages);
      if (assistantActions.length > 0) {
        summaryParts.push(`Assistant provided: ${assistantActions.join(', ')}`);
      }
    }

    // Include key entities
    const keyEntities = Object.entries(entities)
      .filter(([key, value]) => value && typeof value !== 'object')
      .slice(0, 5)
      .map(([key, value]) => `${key}: ${value}`);
    
    if (keyEntities.length > 0) {
      summaryParts.push(`Key entities: ${keyEntities.join(', ')}`);
    }

    // Include requirements
    const keyRequirements = Object.entries(requirements)
      .filter(([key, value]) => value && typeof value !== 'object')
      .slice(0, 3)
      .map(([key, value]) => `${key}: ${value}`);
    
    if (keyRequirements.length > 0) {
      summaryParts.push(`Requirements: ${keyRequirements.join(', ')}`);
    }

    return summaryParts.join('. ') || 'Previous conversation context preserved.';
  }

  /**
   * Extract key intents from user messages
   */
  private extractKeyIntents(messages: ConversationMessage[]): string[] {
    const intents: string[] = [];
    const keywords = {
      'workflow creation': ['create', 'build', 'design', 'workflow'],
      'data analysis': ['analyze', 'report', 'data', 'metrics'],
      'recommendations': ['recommend', 'suggest', 'advice'],
      'troubleshooting': ['issue', 'problem', 'error', 'fix'],
      'configuration': ['configure', 'setup', 'settings'],
    };

    for (const message of messages) {
      const content = message.content.toLowerCase();
      for (const [intent, words] of Object.entries(keywords)) {
        if (words.some(word => content.includes(word))) {
          if (!intents.includes(intent)) {
            intents.push(intent);
          }
        }
      }
    }

    return intents;
  }

  /**
   * Extract key actions from assistant messages
   */
  private extractKeyActions(messages: ConversationMessage[]): string[] {
    const actions: string[] = [];
    const keywords = {
      'workflow recommendations': ['workflow', 'recommend', 'process'],
      'data insights': ['data', 'analysis', 'insights', 'metrics'],
      'configuration guidance': ['configure', 'setup', 'settings'],
      'troubleshooting help': ['troubleshoot', 'fix', 'resolve'],
    };

    for (const message of messages) {
      const content = message.content.toLowerCase();
      for (const [action, words] of Object.entries(keywords)) {
        if (words.some(word => content.includes(word))) {
          if (!actions.includes(action)) {
            actions.push(action);
          }
        }
      }
    }

    return actions;
  }

  /**
   * Generate system message based on context
   */
  private generateSystemMessage(context: ConversationContext): string {
    const parts = ['You are an intelligent workflow assistant.'];

    if (context.domain) {
      parts.push(`Domain: ${context.domain}.`);
    }

    if (Object.keys(context.entities).length > 0) {
      const entitySummary = Object.entries(context.entities)
        .slice(0, 3)
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ');
      parts.push(`Key entities: ${entitySummary}.`);
    }

    if (Object.keys(context.requirements).length > 0) {
      const reqSummary = Object.entries(context.requirements)
        .slice(0, 3)
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ');
      parts.push(`Requirements: ${reqSummary}.`);
    }

    if (context.intents.length > 0) {
      const recentIntent = context.intents[context.intents.length - 1];
      parts.push(`Recent intent: ${recentIntent.intent} (confidence: ${recentIntent.confidence}).`);
    }

    if (context.state && context.state !== 'idle') {
      parts.push(`Current state: ${context.state}.`);
    }

    return parts.join(' ');
  }

  /**
   * Check if context needs optimization
   */
  private needsOptimization(context: ConversationContext): boolean {
    const messageCount = context.messages.length;
    const tokenCount = context.tokenUsage.currentSession;
    const lastOptimization = context.tokenUsage.lastOptimization;
    
    // Optimize if too many messages
    if (messageCount > this.maxMessages) return true;
    
    // Optimize if too many tokens
    if (tokenCount > this.maxTokens) return true;
    
    // Optimize if haven't optimized in a while and have significant content
    if (lastOptimization) {
      const timeSinceOptimization = Date.now() - new Date(lastOptimization).getTime();
      const hoursSinceOptimization = timeSinceOptimization / (1000 * 60 * 60);
      if (hoursSinceOptimization > 2 && messageCount > 30) return true;
    }
    
    return false;
  }

  /**
   * Create new conversation context
   */
  private createNewContext(
    sessionId: string,
    userId: string,
    tenantId: string,
    domain?: string
  ): ConversationContext {
    return {
      sessionId,
      userId,
      tenantId,
      messages: [],
      entities: {},
      intents: [],
      requirements: {},
      preferences: {},
      domain,
      state: 'idle',
      metadata: {},
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      tokenUsage: {
        total: 0,
        currentSession: 0,
        lastOptimization: '',
      },
    };
  }

  /**
   * Clear context for session
   */
  clearContext(sessionId: string): boolean {
    return this.contexts.delete(sessionId);
  }

  /**
   * Get context summary for external use
   */
  getContextSummary(sessionId: string): {
    messageCount: number;
    tokenUsage: number;
    entities: number;
    requirements: number;
    state: string;
    lastActivity: string;
  } | null {
    const context = this.contexts.get(sessionId);
    if (!context) return null;

    return {
      messageCount: context.messages.length,
      tokenUsage: context.tokenUsage.currentSession,
      entities: Object.keys(context.entities).length,
      requirements: Object.keys(context.requirements).length,
      state: context.state,
      lastActivity: context.lastActivity,
    };
  }

  /**
   * Cleanup expired contexts
   */
  cleanup(): number {
    const now = Date.now();
    let cleaned = 0;

    for (const [sessionId, context] of this.contexts.entries()) {
      const lastActivity = new Date(context.lastActivity).getTime();
      if (now - lastActivity > this.maxAge) {
        this.contexts.delete(sessionId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      log.info('Cleaned up expired contexts', { count: cleaned });
    }

    return cleaned;
  }

  /**
   * Get active context count
   */
  getActiveContextCount(): number {
    return this.contexts.size;
  }

  /**
   * Export context for persistence
   */
  exportContext(sessionId: string): ConversationContext | null {
    return this.contexts.get(sessionId) || null;
  }

  /**
   * Import context from persistence
   */
  importContext(context: ConversationContext): void {
    this.contexts.set(context.sessionId, context);
  }
}