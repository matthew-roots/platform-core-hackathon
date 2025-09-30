/**
 * Pattern Recognition Service
 * Identifies patterns in workflows and user behavior for recommendations
 */

import { LLMService } from './llm.service';
import { PromptTemplates } from '../core/prompt-templates';
import { ResponseCache } from '../utils/response-cache';
import log from 'encore.dev/log';

export interface WorkflowPattern {
  id: string;
  name: string;
  type: 'data_flow' | 'approval_process' | 'notification' | 'integration' | 'validation' | 'transformation';
  description: string;
  steps: Array<{
    id: string;
    name: string;
    type: string;
    inputs: string[];
    outputs: string[];
    conditions?: string[];
  }>;
  triggers: Array<{
    type: 'schedule' | 'event' | 'manual' | 'api';
    configuration: Record<string, any>;
  }>;
  frequency: number; // How often this pattern is used
  successRate: number; // Success rate of workflows using this pattern
  averageDuration: number; // Average execution time in seconds
  metadata: {
    createdAt: string;
    lastUsed: string;
    usageCount: number;
    domains: string[];
    complexity: 'low' | 'medium' | 'high';
  };
}

export interface SimilarityScore {
  workflowId: string;
  similarity: number;
  matchingAspects: string[];
  differences: string[];
  reusability: 'high' | 'medium' | 'low';
  confidence: number;
}

export interface PatternAnalysis {
  detectedPatterns: Array<{
    patternType: string;
    confidence: number;
    frequency: number;
    applicableWorkflows: string[];
  }>;
  similarityScores: SimilarityScore[];
  recommendations: Array<{
    type: 'reuse' | 'modify' | 'create_new';
    workflowId?: string;
    reasoning: string;
    effortReduction: number; // Percentage
    confidence: number;
  }>;
  processingTime: number;
}

export interface RequirementPattern {
  category: string;
  keywords: string[];
  entityTypes: string[];
  commonValues: string[];
  priority: number;
  workflow_types: string[];
}

export class PatternRecognitionService {
  private llmService = new LLMService();
  private cache = new ResponseCache<PatternAnalysis>();
  private patterns = new Map<string, WorkflowPattern>();
  private requirementPatterns = new Map<string, RequirementPattern>();
  private analysisCount = 0;

  constructor() {
    this.initializeCommonPatterns();
    this.initializeRequirementPatterns();
  }

  /**
   * Initialize common workflow patterns
   */
  private initializeCommonPatterns(): void {
    const commonPatterns: WorkflowPattern[] = [
      {
        id: 'data_processing_etl',
        name: 'ETL Data Processing',
        type: 'data_flow',
        description: 'Extract, Transform, Load pattern for data processing',
        steps: [
          {
            id: 'extract',
            name: 'Extract Data',
            type: 'data_extraction',
            inputs: ['data_source'],
            outputs: ['raw_data'],
          },
          {
            id: 'transform',
            name: 'Transform Data',
            type: 'data_transformation',
            inputs: ['raw_data', 'transformation_rules'],
            outputs: ['cleaned_data'],
          },
          {
            id: 'load',
            name: 'Load Data',
            type: 'data_loading',
            inputs: ['cleaned_data', 'destination'],
            outputs: ['success_status'],
          },
        ],
        triggers: [
          { type: 'schedule', configuration: { cron: '0 2 * * *' } },
          { type: 'event', configuration: { source: 'file_upload' } },
        ],
        frequency: 85,
        successRate: 0.95,
        averageDuration: 1800,
        metadata: {
          createdAt: '2024-01-01T00:00:00Z',
          lastUsed: new Date().toISOString(),
          usageCount: 450,
          domains: ['finance', 'marketing', 'operations'],
          complexity: 'medium',
        },
      },
      {
        id: 'approval_workflow',
        name: 'Multi-level Approval',
        type: 'approval_process',
        description: 'Sequential approval process with escalation',
        steps: [
          {
            id: 'submit',
            name: 'Submit Request',
            type: 'form_submission',
            inputs: ['request_data'],
            outputs: ['request_id'],
          },
          {
            id: 'manager_approval',
            name: 'Manager Approval',
            type: 'approval',
            inputs: ['request_id'],
            outputs: ['approval_status'],
            conditions: ['amount < 10000'],
          },
          {
            id: 'director_approval',
            name: 'Director Approval',
            type: 'approval',
            inputs: ['request_id'],
            outputs: ['final_status'],
            conditions: ['amount >= 10000'],
          },
          {
            id: 'notification',
            name: 'Send Notification',
            type: 'notification',
            inputs: ['final_status'],
            outputs: ['notification_sent'],
          },
        ],
        triggers: [
          { type: 'event', configuration: { source: 'form_submission' } },
        ],
        frequency: 67,
        successRate: 0.92,
        averageDuration: 86400, // 24 hours
        metadata: {
          createdAt: '2024-01-01T00:00:00Z',
          lastUsed: new Date().toISOString(),
          usageCount: 320,
          domains: ['finance', 'hr', 'procurement'],
          complexity: 'medium',
        },
      },
      {
        id: 'notification_workflow',
        name: 'Multi-channel Notification',
        type: 'notification',
        description: 'Send notifications across multiple channels',
        steps: [
          {
            id: 'prepare_message',
            name: 'Prepare Message',
            type: 'message_preparation',
            inputs: ['template', 'data'],
            outputs: ['formatted_message'],
          },
          {
            id: 'send_email',
            name: 'Send Email',
            type: 'email_notification',
            inputs: ['formatted_message', 'recipients'],
            outputs: ['email_status'],
          },
          {
            id: 'send_slack',
            name: 'Send Slack',
            type: 'slack_notification',
            inputs: ['formatted_message', 'channels'],
            outputs: ['slack_status'],
          },
          {
            id: 'log_notification',
            name: 'Log Notification',
            type: 'logging',
            inputs: ['email_status', 'slack_status'],
            outputs: ['log_entry'],
          },
        ],
        triggers: [
          { type: 'event', configuration: { source: 'system_alert' } },
          { type: 'api', configuration: { endpoint: '/notify' } },
        ],
        frequency: 92,
        successRate: 0.98,
        averageDuration: 300,
        metadata: {
          createdAt: '2024-01-01T00:00:00Z',
          lastUsed: new Date().toISOString(),
          usageCount: 520,
          domains: ['operations', 'support', 'monitoring'],
          complexity: 'low',
        },
      },
    ];

    for (const pattern of commonPatterns) {
      this.patterns.set(pattern.id, pattern);
    }
  }

  /**
   * Initialize requirement patterns for better matching
   */
  private initializeRequirementPatterns(): void {
    const reqPatterns: RequirementPattern[] = [
      {
        category: 'data_processing',
        keywords: ['data', 'process', 'transform', 'clean', 'etl', 'extract', 'load'],
        entityTypes: ['data_source', 'file_format', 'frequency'],
        commonValues: ['daily', 'csv', 'json', 'database', 'api'],
        priority: 1,
        workflow_types: ['data_flow', 'integration'],
      },
      {
        category: 'approval',
        keywords: ['approve', 'review', 'authorize', 'validate', 'sign-off'],
        entityTypes: ['role_title', 'department', 'currency'],
        commonValues: ['manager', 'director', 'finance', 'hr'],
        priority: 2,
        workflow_types: ['approval_process'],
      },
      {
        category: 'notification',
        keywords: ['notify', 'alert', 'message', 'email', 'slack', 'send'],
        entityTypes: ['email', 'system_name', 'frequency'],
        commonValues: ['email', 'slack', 'immediate', 'daily'],
        priority: 3,
        workflow_types: ['notification'],
      },
      {
        category: 'integration',
        keywords: ['integrate', 'connect', 'sync', 'api', 'webhook'],
        entityTypes: ['system_name', 'technology', 'file_format'],
        commonValues: ['api', 'webhook', 'json', 'xml', 'rest'],
        priority: 2,
        workflow_types: ['integration', 'data_flow'],
      },
      {
        category: 'monitoring',
        keywords: ['monitor', 'track', 'log', 'audit', 'alert'],
        entityTypes: ['system_name', 'frequency', 'technology'],
        commonValues: ['continuous', 'real-time', 'daily', 'hourly'],
        priority: 2,
        workflow_types: ['validation', 'notification'],
      },
    ];

    for (const pattern of reqPatterns) {
      this.requirementPatterns.set(pattern.category, pattern);
    }
  }

  /**
   * Analyze patterns in current requirements against existing workflows
   */
  async analyzePatterns(
    currentRequirements: Record<string, any>,
    existingWorkflows: Array<Record<string, any>> = [],
    organizationId?: string
  ): Promise<PatternAnalysis> {
    const startTime = Date.now();
    this.analysisCount++;

    try {
      // Check cache first
      const cacheKey = this.cache.generateKey({
        requirements: currentRequirements,
        workflowCount: existingWorkflows.length,
        organizationId,
      });

      const cached = this.cache.get(cacheKey);
      if (cached) {
        log.debug('Pattern analysis served from cache', { organizationId });
        return cached;
      }

      // Perform pattern analysis
      const [detectedPatterns, similarityScores] = await Promise.all([
        this.detectPatterns(currentRequirements),
        this.calculateSimilarityScores(currentRequirements, existingWorkflows),
      ]);

      // Generate recommendations
      const recommendations = this.generateRecommendations(detectedPatterns, similarityScores);

      const result: PatternAnalysis = {
        detectedPatterns,
        similarityScores,
        recommendations,
        processingTime: Date.now() - startTime,
      };

      // Cache the result
      this.cache.set(cacheKey, result, 1800, { // 30 minutes
        organizationId,
        requirementHash: this.hashRequirements(currentRequirements),
      });

      log.info('Pattern analysis completed', {
        organizationId,
        detectedPatterns: detectedPatterns.length,
        similarWorkflows: similarityScores.length,
        processingTime: result.processingTime,
      });

      return result;
    } catch (error) {
      log.error('Pattern analysis failed', { organizationId, error });

      // Return fallback analysis
      return {
        detectedPatterns: [],
        similarityScores: [],
        recommendations: [{
          type: 'create_new',
          reasoning: 'Pattern analysis failed, creating new workflow recommended',
          effortReduction: 0,
          confidence: 0.3,
        }],
        processingTime: Date.now() - startTime,
      };
    }
  }

  /**
   * Detect patterns in requirements using both rule-based and LLM analysis
   */
  private async detectPatterns(requirements: Record<string, any>): Promise<Array<{
    patternType: string;
    confidence: number;
    frequency: number;
    applicableWorkflows: string[];
  }>> {
    const detectedPatterns: Array<{
      patternType: string;
      confidence: number;
      frequency: number;
      applicableWorkflows: string[];
    }> = [];

    // Rule-based pattern detection
    const ruleBasedPatterns = this.detectRuleBasedPatterns(requirements);
    detectedPatterns.push(...ruleBasedPatterns);

    // LLM-based pattern detection for complex scenarios
    try {
      const llmPatterns = await this.detectLLMPatterns(requirements);
      detectedPatterns.push(...llmPatterns);
    } catch (error) {
      log.warn('LLM pattern detection failed, using rule-based only', { error });
    }

    // Merge and deduplicate patterns
    return this.mergePatterns(detectedPatterns);
  }

  /**
   * Rule-based pattern detection using keyword matching
   */
  private detectRuleBasedPatterns(requirements: Record<string, any>): Array<{
    patternType: string;
    confidence: number;
    frequency: number;
    applicableWorkflows: string[];
  }> {
    const patterns: Array<{
      patternType: string;
      confidence: number;
      frequency: number;
      applicableWorkflows: string[];
    }> = [];

    const requirementText = JSON.stringify(requirements).toLowerCase();

    for (const [category, pattern] of this.requirementPatterns) {
      let score = 0;
      const matchedKeywords: string[] = [];

      // Check keyword matches
      for (const keyword of pattern.keywords) {
        if (requirementText.includes(keyword)) {
          score += 1;
          matchedKeywords.push(keyword);
        }
      }

      // Check entity type matches
      for (const entityType of pattern.entityTypes) {
        if (requirementText.includes(entityType)) {
          score += 0.5;
        }
      }

      // Calculate confidence based on matches
      const maxScore = pattern.keywords.length + (pattern.entityTypes.length * 0.5);
      const confidence = maxScore > 0 ? Math.min(0.9, score / maxScore) : 0;

      if (confidence > 0.3) {
        // Find applicable workflows
        const applicableWorkflows = Array.from(this.patterns.values())
          .filter(workflow => pattern.workflow_types.includes(workflow.type))
          .map(workflow => workflow.id);

        patterns.push({
          patternType: category,
          confidence,
          frequency: this.getPatternFrequency(category),
          applicableWorkflows,
        });
      }
    }

    return patterns.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * LLM-based pattern detection for complex requirements
   */
  private async detectLLMPatterns(requirements: Record<string, any>): Promise<Array<{
    patternType: string;
    confidence: number;
    frequency: number;
    applicableWorkflows: string[];
  }>> {
    const prompt = PromptTemplates.getPatternRecognitionPrompt(
      requirements,
      Array.from(this.patterns.values())
    );

    const llmResponse = await this.llmService.generateCompletion({
      prompt,
      temperature: 0.1,
      maxTokens: 6000, // Increased from 1500 to allow proper context preservation
      cacheKey: `pattern_llm_${this.hashRequirements(requirements)}`,
      cacheTtl: 3600,
    });

    try {
      const parsed = JSON.parse(llmResponse.content);
      return parsed.patterns_identified || [];
    } catch (parseError) {
      log.warn('Failed to parse LLM pattern response', { parseError });
      return [];
    }
  }

  /**
   * Calculate similarity scores between requirements and existing workflows
   */
  private async calculateSimilarityScores(
    requirements: Record<string, any>,
    existingWorkflows: Array<Record<string, any>>
  ): Promise<SimilarityScore[]> {
    const similarities: SimilarityScore[] = [];

    for (const workflow of existingWorkflows) {
      const similarity = this.calculateWorkflowSimilarity(requirements, workflow);
      if (similarity.similarity > 0.3) { // Only include reasonably similar workflows
        similarities.push(similarity);
      }
    }

    // Sort by similarity score
    return similarities.sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Calculate similarity between requirements and a specific workflow
   */
  private calculateWorkflowSimilarity(
    requirements: Record<string, any>,
    workflow: Record<string, any>
  ): SimilarityScore {
    const reqText = JSON.stringify(requirements).toLowerCase();
    const workflowText = JSON.stringify(workflow).toLowerCase();

    // Extract keywords from both
    const reqKeywords = this.extractKeywords(reqText);
    const workflowKeywords = this.extractKeywords(workflowText);

    // Calculate Jaccard similarity
    const intersection = reqKeywords.filter(k => workflowKeywords.includes(k));
    const union = [...new Set([...reqKeywords, ...workflowKeywords])];
    const jaccardSimilarity = union.length > 0 ? intersection.length / union.length : 0;

    // Calculate semantic similarity (simplified)
    const semanticSimilarity = this.calculateSemanticSimilarity(requirements, workflow);

    // Weighted average
    const similarity = (jaccardSimilarity * 0.6) + (semanticSimilarity * 0.4);

    // Identify matching aspects and differences
    const matchingAspects = this.identifyMatchingAspects(requirements, workflow);
    const differences = this.identifyDifferences(requirements, workflow);

    // Determine reusability
    const reusability = this.determineReusability(similarity, matchingAspects.length);

    return {
      workflowId: workflow.id || workflow.name || 'unknown',
      similarity,
      matchingAspects,
      differences,
      reusability,
      confidence: Math.min(0.95, similarity + 0.1),
    };
  }

  /**
   * Generate recommendations based on detected patterns and similarities
   */
  private generateRecommendations(
    detectedPatterns: Array<{
      patternType: string;
      confidence: number;
      frequency: number;
      applicableWorkflows: string[];
    }>,
    similarityScores: SimilarityScore[]
  ): Array<{
    type: 'reuse' | 'modify' | 'create_new';
    workflowId?: string;
    reasoning: string;
    effortReduction: number;
    confidence: number;
  }> {
    const recommendations: Array<{
      type: 'reuse' | 'modify' | 'create_new';
      workflowId?: string;
      reasoning: string;
      effortReduction: number;
      confidence: number;
    }> = [];

    // Check for high-similarity workflows
    const highSimilarity = similarityScores.filter(s => s.similarity > 0.8);
    for (const similar of highSimilarity.slice(0, 2)) { // Top 2
      recommendations.push({
        type: 'reuse',
        workflowId: similar.workflowId,
        reasoning: `High similarity (${(similar.similarity * 100).toFixed(1)}%) with existing workflow. Matching aspects: ${similar.matchingAspects.join(', ')}.`,
        effortReduction: Math.round(similar.similarity * 80), // Up to 80% effort reduction
        confidence: similar.confidence,
      });
    }

    // Check for medium-similarity workflows
    const mediumSimilarity = similarityScores.filter(s => s.similarity > 0.5 && s.similarity <= 0.8);
    for (const similar of mediumSimilarity.slice(0, 2)) { // Top 2
      recommendations.push({
        type: 'modify',
        workflowId: similar.workflowId,
        reasoning: `Moderate similarity (${(similar.similarity * 100).toFixed(1)}%) with existing workflow. Can be modified to meet requirements.`,
        effortReduction: Math.round(similar.similarity * 60), // Up to 60% effort reduction
        confidence: similar.confidence * 0.8, // Lower confidence for modifications
      });
    }

    // Check for common patterns
    const commonPatterns = detectedPatterns.filter(p => p.frequency > 50);
    for (const pattern of commonPatterns.slice(0, 1)) { // Top 1
      recommendations.push({
        type: 'create_new',
        reasoning: `Common pattern detected (${pattern.patternType}) with high frequency (${pattern.frequency}%). Use established template.`,
        effortReduction: Math.round(pattern.confidence * 40), // Up to 40% effort reduction
        confidence: pattern.confidence,
      });
    }

    // Default recommendation if none above
    if (recommendations.length === 0) {
      recommendations.push({
        type: 'create_new',
        reasoning: 'No similar workflows or common patterns found. Creating a new workflow is recommended.',
        effortReduction: 0,
        confidence: 0.6,
      });
    }

    return recommendations.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Utility methods
   */
  private extractKeywords(text: string): string[] {
    // Simple keyword extraction - in production, use more sophisticated NLP
    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 3);

    return [...new Set(words)];
  }

  private calculateSemanticSimilarity(req: Record<string, any>, workflow: Record<string, any>): number {
    // Simplified semantic similarity based on field overlap
    const reqFields = new Set(Object.keys(req));
    const workflowFields = new Set(Object.keys(workflow));

    const commonFields = new Set([...reqFields].filter(f => workflowFields.has(f)));
    const totalFields = new Set([...reqFields, ...workflowFields]);

    return totalFields.size > 0 ? commonFields.size / totalFields.size : 0;
  }

  private identifyMatchingAspects(req: Record<string, any>, workflow: Record<string, any>): string[] {
    const aspects: string[] = [];

    // Check for matching field values
    for (const [key, value] of Object.entries(req)) {
      if (workflow[key] === value) {
        aspects.push(`${key}: ${value}`);
      }
    }

    return aspects;
  }

  private identifyDifferences(req: Record<string, any>, workflow: Record<string, any>): string[] {
    const differences: string[] = [];

    for (const [key, value] of Object.entries(req)) {
      if (workflow[key] && workflow[key] !== value) {
        differences.push(`${key}: ${value} vs ${workflow[key]}`);
      }
    }

    return differences;
  }

  private determineReusability(similarity: number, matchingAspects: number): 'high' | 'medium' | 'low' {
    if (similarity > 0.8 && matchingAspects > 3) return 'high';
    if (similarity > 0.5 && matchingAspects > 1) return 'medium';
    return 'low';
  }

  private getPatternFrequency(category: string): number {
    // In production, this would query actual usage statistics
    const frequencies: Record<string, number> = {
      data_processing: 85,
      approval: 67,
      notification: 92,
      integration: 73,
      monitoring: 56,
    };

    return frequencies[category] || 30;
  }

  private mergePatterns(patterns: Array<{
    patternType: string;
    confidence: number;
    frequency: number;
    applicableWorkflows: string[];
  }>): Array<{
    patternType: string;
    confidence: number;
    frequency: number;
    applicableWorkflows: string[];
  }> {
    const merged = new Map<string, {
      patternType: string;
      confidence: number;
      frequency: number;
      applicableWorkflows: string[];
    }>();

    for (const pattern of patterns) {
      const existing = merged.get(pattern.patternType);
      if (existing) {
        // Take the higher confidence
        if (pattern.confidence > existing.confidence) {
          merged.set(pattern.patternType, pattern);
        }
      } else {
        merged.set(pattern.patternType, pattern);
      }
    }

    return Array.from(merged.values());
  }

  private hashRequirements(requirements: Record<string, any>): string {
    const str = JSON.stringify(requirements);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString();
  }

  /**
   * Get pattern analytics
   */
  getPatternAnalytics(): {
    totalAnalyses: number;
    commonPatterns: Array<{ pattern: string; frequency: number }>;
    averageProcessingTime: number;
    cacheHitRate: number;
  } {
    return {
      totalAnalyses: this.analysisCount,
      commonPatterns: [
        { pattern: 'notification', frequency: 92 },
        { pattern: 'data_processing', frequency: 85 },
        { pattern: 'integration', frequency: 73 },
        { pattern: 'approval', frequency: 67 },
        { pattern: 'monitoring', frequency: 56 },
      ],
      averageProcessingTime: 250, // ms
      cacheHitRate: this.cache.getStats().hitRate,
    };
  }

  /**
   * Add custom pattern
   */
  addPattern(pattern: WorkflowPattern): void {
    this.patterns.set(pattern.id, pattern);
    log.info('Added custom workflow pattern', { patternId: pattern.id, type: pattern.type });
  }

  /**
   * Update pattern usage statistics
   */
  updatePatternUsage(patternId: string): void {
    const pattern = this.patterns.get(patternId);
    if (pattern) {
      pattern.metadata.usageCount++;
      pattern.metadata.lastUsed = new Date().toISOString();
      pattern.frequency = Math.min(100, pattern.frequency + 1);
    }
  }

  /**
   * Get all patterns
   */
  getAllPatterns(): WorkflowPattern[] {
    return Array.from(this.patterns.values());
  }

  /**
   * Search patterns by criteria
   */
  searchPatterns(criteria: {
    type?: string;
    domain?: string;
    complexity?: string;
    minSuccessRate?: number;
  }): WorkflowPattern[] {
    const patterns = Array.from(this.patterns.values());

    return patterns.filter(pattern => {
      if (criteria.type && pattern.type !== criteria.type) return false;
      if (criteria.domain && !pattern.metadata.domains.includes(criteria.domain)) return false;
      if (criteria.complexity && pattern.metadata.complexity !== criteria.complexity) return false;
      if (criteria.minSuccessRate && pattern.successRate < criteria.minSuccessRate) return false;
      return true;
    });
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.cache.cleanup();
    log.info('Pattern recognition service cleanup completed');
  }
}
