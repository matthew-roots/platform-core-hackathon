/**
 * Intent Analysis Service
 * Analyzes user intent and extracts entities from natural language input
 */

import { LLMService } from './llm.service';
import { EntityExtractor, type EntityExtractionResult } from '../core/entity-extractor';
import { PromptTemplates, type IntentAnalysisContext } from '../core/prompt-templates';
import type { IntentAnalysisRequestDto, IntentAnalysisResponseDto } from '../dto';
import log from 'encore.dev/log';

export interface IntentAnalysisResult {
  primaryIntent: string;
  confidence: number;
  secondaryIntents: string[];
  entities: EntityExtractionResult;
  workflowRelated: boolean;
  analyticsRelated: boolean;
  requiresContext: boolean;
  reasoning: string;
  processingTime: number;
  fallbackUsed: boolean;
}

export interface IntentPattern {
  intent: string;
  keywords: string[];
  phrases: string[];
  confidence: number;
  entityTypes: string[];
}

export class IntentAnalysisService {
  private llmService = new LLMService();
  private entityExtractor = new EntityExtractor();
  private intentPatterns: Map<string, IntentPattern> = new Map();
  private analysisCount = 0;
  private fallbackCount = 0;

  constructor() {
    this.initializeIntentPatterns();
  }

  /**
   * Initialize intent recognition patterns for fallback
   */
  private initializeIntentPatterns(): void {
    this.intentPatterns = new Map([
      ['create_workflow', {
        intent: 'create_workflow',
        keywords: ['create', 'build', 'make', 'design', 'develop', 'setup', 'configure'],
        phrases: ['create workflow', 'build process', 'new workflow', 'design process', 'automate'],
        confidence: 0.8,
        entityTypes: ['workflow_type', 'system_name', 'frequency'],
      }],
      ['modify_workflow', {
        intent: 'modify_workflow',
        keywords: ['modify', 'change', 'update', 'edit', 'improve', 'optimize', 'fix'],
        phrases: ['modify workflow', 'change process', 'update workflow', 'improve process'],
        confidence: 0.75,
        entityTypes: ['workflow_type', 'system_name'],
      }],
      ['analyze_data', {
        intent: 'analyze_data',
        keywords: ['analyze', 'report', 'data', 'metrics', 'insights', 'dashboard', 'statistics'],
        phrases: ['analyze data', 'generate report', 'data analysis', 'show metrics', 'create dashboard'],
        confidence: 0.8,
        entityTypes: ['system_name', 'date', 'frequency'],
      }],
      ['get_recommendations', {
        intent: 'get_recommendations',
        keywords: ['recommend', 'suggest', 'advice', 'help', 'guidance', 'best', 'optimal'],
        phrases: ['recommend workflow', 'suggest process', 'best practice', 'what should'],
        confidence: 0.7,
        entityTypes: ['workflow_type', 'department', 'technology'],
      }],
      ['ask_question', {
        intent: 'ask_question',
        keywords: ['what', 'how', 'when', 'where', 'why', 'can', 'does', 'is', 'are'],
        phrases: ['how to', 'what is', 'can you', 'is it possible', 'how does'],
        confidence: 0.6,
        entityTypes: ['technology', 'system_name'],
      }],
      ['request_help', {
        intent: 'request_help',
        keywords: ['help', 'support', 'assist', 'guide', 'explain', 'show', 'teach'],
        phrases: ['help me', 'need help', 'can you help', 'show me how', 'guide me'],
        confidence: 0.7,
        entityTypes: ['workflow_type', 'technology'],
      }],
      ['provide_feedback', {
        intent: 'provide_feedback',
        keywords: ['feedback', 'comment', 'issue', 'problem', 'bug', 'error', 'wrong'],
        phrases: ['have feedback', 'found issue', 'there is problem', 'not working'],
        confidence: 0.75,
        entityTypes: ['system_name', 'workflow_type'],
      }],
      ['deploy_workflow', {
        intent: 'deploy_workflow',
        keywords: ['deploy', 'launch', 'start', 'activate', 'run', 'execute', 'go'],
        phrases: ['deploy workflow', 'launch process', 'start workflow', 'activate process'],
        confidence: 0.8,
        entityTypes: ['workflow_type', 'system_name'],
      }],
      ['troubleshoot', {
        intent: 'troubleshoot',
        keywords: ['troubleshoot', 'debug', 'fix', 'resolve', 'error', 'issue', 'problem'],
        phrases: ['troubleshoot issue', 'debug problem', 'fix error', 'resolve issue'],
        confidence: 0.8,
        entityTypes: ['system_name', 'workflow_type', 'technology'],
      }],
    ]);
  }

  /**
   * Analyze user intent with LLM and fallback to pattern matching
   */
  async analyzeIntent(request: IntentAnalysisRequestDto): Promise<IntentAnalysisResponseDto> {
    const startTime = Date.now();
    this.analysisCount++;

    try {
      // First try LLM-based analysis
      const llmResult = await this.analyzeLLMIntent(request);

      if (llmResult) {
        log.info('Intent analysis completed with LLM', {
          intent: llmResult.primaryIntent,
          confidence: llmResult.confidence,
          processingTime: llmResult.processingTime,
        });

        return this.convertToDto(llmResult);
      }
    } catch (error) {
      log.warn('LLM intent analysis failed, using fallback', {
        error: error instanceof Error ? error.message : String(error)
      });
    }

    // Fallback to pattern-based analysis
    const fallbackResult = await this.analyzeFallbackIntent(request);
    this.fallbackCount++;

    log.info('Intent analysis completed with fallback', {
      intent: fallbackResult.primaryIntent,
      confidence: fallbackResult.confidence,
      processingTime: fallbackResult.processingTime,
    });

    return this.convertToDto(fallbackResult);
  }

  /**
   * Analyze intent using LLM
   */
  private async analyzeLLMIntent(request: IntentAnalysisRequestDto): Promise<IntentAnalysisResult | null> {
    const startTime = Date.now();

    try {
      // Prepare context for LLM
      const context: IntentAnalysisContext = {
        userMessage: request.message,
        sessionContext: request.context,
        analysisType: request.analysis_type || 'general',
      };

      // Generate structured response using LLM
      const llmResponse = await this.llmService.generateFromTemplate('intent', context, {
        temperature: 0.1, // Low temperature for consistent intent classification
        maxTokens: 8000, // Increased from 1500 to allow proper context preservation
        cacheKey: `intent_${this.hashMessage(request.message)}`,
        cacheTtl: 3600, // Cache for 1 hour
      });

      // Parse the structured response
      const parsed = JSON.parse(llmResponse.content);

      // Extract entities in parallel
      const entityResult = await this.entityExtractor.extractEntities(
        request.message,
        this.determineDomain(parsed.primary_intent)
      );

      return {
        primaryIntent: parsed.primary_intent || 'ask_question',
        confidence: parsed.confidence || 0.7,
        secondaryIntents: parsed.secondary_intents || [],
        entities: entityResult,
        workflowRelated: parsed.workflow_related || false,
        analyticsRelated: parsed.analytics_related || false,
        requiresContext: parsed.requires_context || false,
        reasoning: parsed.reasoning || 'LLM-based analysis',
        processingTime: Date.now() - startTime,
        fallbackUsed: false,
      };
    } catch (error) {
      log.error('LLM intent analysis error', { error });
      return null;
    }
  }

  /**
   * Analyze intent using pattern matching (fallback)
   */
  private async analyzeFallbackIntent(request: IntentAnalysisRequestDto): Promise<IntentAnalysisResult> {
    const startTime = Date.now();
    const message = request.message.toLowerCase();

    // Score each intent pattern
    const intentScores = new Map<string, number>();

    for (const [intentName, pattern] of this.intentPatterns) {
      let score = 0;

      // Check keywords
      for (const keyword of pattern.keywords) {
        if (message.includes(keyword)) {
          score += 1;
        }
      }

      // Check phrases (higher weight)
      for (const phrase of pattern.phrases) {
        if (message.includes(phrase)) {
          score += 2;
        }
      }

      // Normalize score
      const maxPossibleScore = pattern.keywords.length + (pattern.phrases.length * 2);
      const normalizedScore = maxPossibleScore > 0 ? score / maxPossibleScore : 0;

      if (normalizedScore > 0) {
        intentScores.set(intentName, normalizedScore * pattern.confidence);
      }
    }

    // Find highest scoring intent
    let primaryIntent = 'ask_question'; // Default intent
    let confidence = 0.4; // Lower confidence for pattern matching
    let secondaryIntents: string[] = [];

    if (intentScores.size > 0) {
      const sortedIntents = Array.from(intentScores.entries())
        .sort(([, a], [, b]) => b - a);

      primaryIntent = sortedIntents[0][0];
      confidence = Math.min(0.8, sortedIntents[0][1]); // Cap at 0.8 for pattern matching

      // Get secondary intents (those with score > 0.3)
      secondaryIntents = sortedIntents
        .slice(1, 4) // Take up to 3 secondary intents
        .filter(([, score]) => score > 0.3)
        .map(([intent]) => intent);
    }

    // Extract entities
    const entityResult = await this.entityExtractor.extractEntities(
      request.message,
      this.determineDomain(primaryIntent),
      true, // Use pattern matching
      false // Don't use LLM for fallback
    );

    // Determine flags
    const workflowRelated = this.isWorkflowRelated(primaryIntent, message);
    const analyticsRelated = this.isAnalyticsRelated(primaryIntent, message);
    const requiresContext = this.requiresContext(primaryIntent, message);

    return {
      primaryIntent,
      confidence,
      secondaryIntents,
      entities: entityResult,
      workflowRelated,
      analyticsRelated,
      requiresContext,
      reasoning: 'Pattern-based analysis with keyword matching',
      processingTime: Date.now() - startTime,
      fallbackUsed: true,
    };
  }

  /**
   * Batch analyze multiple messages
   */
  async batchAnalyzeIntent(
    messages: string[],
    context?: Record<string, any>
  ): Promise<(IntentAnalysisResult | null)[]> { // TODO: (IntentAnalysisResult | null)[] nulls
    const requests = messages.map(message => ({
      message,
      context,
      analysis_type: 'batch',
    }));

    const results: (IntentAnalysisResult | null)[] = [];

    // Process in small batches to avoid overwhelming the system
    const batchSize = 5;
    for (let i = 0; i < requests.length; i += batchSize) {
      const batch = requests.slice(i, i + batchSize);

      const batchPromises = batch.map(request =>
        this.analyzeLLMIntent(request).catch(() => this.analyzeFallbackIntent(request))
      );

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Get intent confidence threshold recommendations
   */
  getConfidenceThresholds(): {
    high: number;
    medium: number;
    low: number;
    recommendations: Record<string, string>;
  } {
    return {
      high: 0.8,
      medium: 0.6,
      low: 0.4,
      recommendations: {
        'above_0.8': 'Proceed with high confidence',
        '0.6_to_0.8': 'Proceed with confirmation',
        '0.4_to_0.6': 'Ask clarifying questions',
        'below_0.4': 'Use fallback or request more information',
      },
    };
  }

  /**
   * Analyze intent patterns over time
   */
  getIntentAnalytics(): {
    totalAnalyses: number;
    fallbackRate: number;
    topIntents: Array<{ intent: string; count: number }>;
    averageConfidence: number;
  } {
    // This would typically pull from a database
    // For now, return basic stats
    return {
      totalAnalyses: this.analysisCount,
      fallbackRate: this.analysisCount > 0 ? this.fallbackCount / this.analysisCount : 0,
      topIntents: [
        { intent: 'create_workflow', count: Math.floor(this.analysisCount * 0.3) },
        { intent: 'ask_question', count: Math.floor(this.analysisCount * 0.25) },
        { intent: 'analyze_data', count: Math.floor(this.analysisCount * 0.2) },
        { intent: 'get_recommendations', count: Math.floor(this.analysisCount * 0.15) },
        { intent: 'modify_workflow', count: Math.floor(this.analysisCount * 0.1) },
      ],
      averageConfidence: 0.75, // Would calculate from actual data
    };
  }

  /**
   * Utility methods
   */
  private convertToDto(result: IntentAnalysisResult): IntentAnalysisResponseDto {
    return {
      primary_intent: result.primaryIntent,
      confidence: result.confidence,
      secondary_intents: result.secondaryIntents,
      entities: this.convertEntitiesToDto(result.entities),
      workflow_related: result.workflowRelated,
      analytics_related: result.analyticsRelated,
      requires_context: result.requiresContext,
    };
  }

  private convertEntitiesToDto(entities: EntityExtractionResult): Record<string, any> {
    return {
      ...entities.workflowEntities,
      ...entities.businessEntities,
      ...entities.technicalEntities,
      ...entities.temporalEntities,
      ...entities.quantitativeEntities,
      confidence: entities.confidence,
      extraction_time: entities.processingTime,
    };
  }

  private hashMessage(message: string): string {
    // Simple hash for cache key
    let hash = 0;
    for (let i = 0; i < message.length; i++) {
      const char = message.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }

  private determineDomain(intent: string): string {
    const domainMap: Record<string, string> = {
      create_workflow: 'automation',
      modify_workflow: 'automation',
      deploy_workflow: 'automation',
      analyze_data: 'analytics',
      troubleshoot: 'technical',
      get_recommendations: 'consulting',
      ask_question: 'general',
      request_help: 'support',
      provide_feedback: 'general',
    };

    return domainMap[intent] || 'general';
  }

  private isWorkflowRelated(intent: string, message: string): boolean {
    const workflowIntents = ['create_workflow', 'modify_workflow', 'deploy_workflow'];
    const workflowKeywords = ['workflow', 'process', 'automation', 'pipeline', 'flow'];

    return workflowIntents.includes(intent) ||
      workflowKeywords.some(keyword => message.includes(keyword));
  }

  private isAnalyticsRelated(intent: string, message: string): boolean {
    const analyticsIntents = ['analyze_data'];
    const analyticsKeywords = ['analytics', 'report', 'data', 'metrics', 'dashboard', 'insights'];

    return analyticsIntents.includes(intent) ||
      analyticsKeywords.some(keyword => message.includes(keyword));
  }

  private requiresContext(intent: string, message: string): boolean {
    const contextRequiredIntents = ['modify_workflow', 'troubleshoot', 'provide_feedback'];
    const contextIndicators = ['this', 'that', 'it', 'current', 'existing', 'previous'];

    return contextRequiredIntents.includes(intent) ||
      contextIndicators.some(indicator => message.includes(indicator));
  }

  /**
   * Add custom intent pattern
   */
  addIntentPattern(pattern: IntentPattern): void {
    this.intentPatterns.set(pattern.intent, pattern);
    log.info('Added custom intent pattern', { intent: pattern.intent });
  }

  /**
   * Update intent pattern
   */
  updateIntentPattern(intent: string, updates: Partial<IntentPattern>): boolean {
    const existing = this.intentPatterns.get(intent);
    if (!existing) return false;

    this.intentPatterns.set(intent, { ...existing, ...updates });
    log.info('Updated intent pattern', { intent });
    return true;
  }

  /**
   * Get supported intents
   */
  getSupportedIntents(): string[] {
    return Array.from(this.intentPatterns.keys());
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.llmService.cleanup();
    log.info('Intent analysis service cleanup completed');
  }
}
