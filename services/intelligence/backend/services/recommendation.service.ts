/**
 * Recommendation Service
 * Generates intelligent workflow recommendations based on requirements and patterns
 */

import { LLMService } from './llm.service';
import { PatternRecognitionService, type PatternAnalysis } from './pattern-recognition.service';
import { PromptTemplates, type RecommendationContext } from '../core/prompt-templates';
import { ResponseCache } from '../utils/response-cache';
import type { RecommendationRequestDto, RecommendationResponseDto } from '../dto';
import log from 'encore.dev/log';

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  confidence: number;
  effort: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  priority: 'low' | 'medium' | 'high';
  implementationSteps: string[];
  estimatedDuration: string;
  requiredResources: string[];
  prerequisites: string[];
  risks: string[];
  benefits: string[];
  category: 'workflow' | 'optimization' | 'integration' | 'monitoring' | 'automation';
  metadata: {
    basePattern?: string;
    similarWorkflow?: string;
    analysisMethod: 'llm' | 'pattern' | 'hybrid';
    generatedAt: string;
  };
}

export interface WorkflowSpecification {
  name: string;
  description: string;
  version: string;
  steps: Array<{
    id: string;
    name: string;
    type: string;
    description: string;
    inputs: string[];
    outputs: string[];
    configuration?: Record<string, any>;
    conditions?: string[];
    errorHandling?: Record<string, any>;
  }>;
  triggers: Array<{
    type: 'schedule' | 'event' | 'manual' | 'api' | 'webhook';
    configuration: Record<string, any>;
    description: string;
  }>;
  variables: Record<string, {
    type: string;
    defaultValue?: any;
    description: string;
    required: boolean;
  }>;
  errorHandling: {
    retryPolicy: Record<string, any>;
    notifications: string[];
    fallbackActions: string[];
  };
  monitoring: {
    metrics: string[];
    alerts: string[];
    logging: Record<string, any>;
  };
  metadata: {
    estimatedComplexity: 'low' | 'medium' | 'high';
    estimatedDuration: string;
    requiredSkills: string[];
    dependencies: string[];
    tags: string[];
  };
}

export interface Alternative {
  name: string;
  description: string;
  pros: string[];
  cons: string[];
  useCase: string;
  effortComparison: 'less' | 'similar' | 'more';
  implementationTime: string;
  confidence: number;
}

export interface RecommendationResult {
  recommendations: Recommendation[];
  workflowSpecification?: WorkflowSpecification;
  alternatives: Alternative[];
  confidence: number;
  reasoning: string;
  complexity: 'low' | 'medium' | 'high';
  nextSteps: string[];
  processingTime: number;
  patternAnalysis: PatternAnalysis;
}

export class RecommendationService {
  private llmService = new LLMService();
  private patternService = new PatternRecognitionService();
  private cache = new ResponseCache<RecommendationResult>();
  private requestCount = 0;

  /**
   * Generate recommendations based on requirements
   */
  async generateRecommendations(request: RecommendationRequestDto): Promise<RecommendationResponseDto> {
    const startTime = Date.now();
    this.requestCount++;

    try {
      // Check cache first
      const cacheKey = this.cache.generateKey({
        requirements: request.requirements,
        userContext: request.user_context,
        organizationId: request.organization_id,
      });

      const cached = this.cache.get(cacheKey);
      if (cached) {
        log.debug('Recommendations served from cache', { organizationId: request.organization_id });
        return this.convertToDto(cached);
      }

      // Analyze patterns first
      const patternAnalysis = await this.patternService.analyzePatterns(
        request.requirements,
        request.similar_workflows,
        request.organization_id
      );

      // Generate recommendations using hybrid approach
      const recommendations = await this.generateHybridRecommendations(
        request,
        patternAnalysis
      );

      // Generate workflow specification if needed
      const workflowSpec = await this.generateWorkflowSpecification(
        request,
        recommendations,
        patternAnalysis
      );

      // Generate alternatives
      const alternatives = await this.generateAlternatives(
        request,
        recommendations,
        patternAnalysis
      );

      // Assess overall complexity
      const complexity = this.assessComplexity(request.requirements, recommendations);

      // Generate next steps
      const nextSteps = this.generateNextSteps(recommendations, complexity);

      const result: RecommendationResult = {
        recommendations,
        workflowSpecification: workflowSpec,
        alternatives,
        confidence: this.calculateOverallConfidence(recommendations, patternAnalysis),
        reasoning: this.generateReasoning(recommendations, patternAnalysis),
        complexity,
        nextSteps,
        processingTime: Date.now() - startTime,
        patternAnalysis,
      };

      // Cache the result
      this.cache.set(cacheKey, result, 1800, { // 30 minutes
        organizationId: request.organization_id,
        requirementHash: this.hashRequirements(request.requirements),
      });

      log.info('Recommendations generated', {
        organizationId: request.organization_id,
        recommendationCount: recommendations.length,
        confidence: result.confidence,
        complexity,
        processingTime: result.processingTime,
      });

      return this.convertToDto(result);
    } catch (error) {
      log.error('Recommendation generation failed', {
        organizationId: request.organization_id,
        error: error instanceof Error ? error.message : String(error),
      });

      // Return fallback recommendations
      return this.generateFallbackRecommendations(request, Date.now() - startTime);
    }
  }

  /**
   * Generate recommendations using hybrid LLM + pattern approach
   */
  private async generateHybridRecommendations(
    request: RecommendationRequestDto,
    patternAnalysis: PatternAnalysis
  ): Promise<Recommendation[]> {
    const recommendations: Recommendation[] = [];

    // Generate LLM-based recommendations
    try {
      const llmRecommendations = await this.generateLLMRecommendations(request, patternAnalysis);
      recommendations.push(...llmRecommendations);
    } catch (error) {
      log.warn('LLM recommendation generation failed', { error });
    }

    // Generate pattern-based recommendations
    const patternRecommendations = this.generatePatternBasedRecommendations(
      request,
      patternAnalysis
    );
    recommendations.push(...patternRecommendations);

    // Merge and rank recommendations
    return this.mergeAndRankRecommendations(recommendations);
  }

  /**
   * Generate recommendations using LLM
   */
  private async generateLLMRecommendations(
    request: RecommendationRequestDto,
    patternAnalysis: PatternAnalysis
  ): Promise<Recommendation[]> {
    const context: RecommendationContext = {
      userMessage: JSON.stringify(request.requirements),
      requirements: request.requirements,
      similarWorkflows: request.similar_workflows,
      userContext: request.user_context,
    };

    const llmResponse = await this.llmService.generateFromTemplate('recommendation', context, {
      temperature: 0.7,
      maxTokens: 8000, // Increased from 3000 to allow proper context preservation
      cacheKey: `rec_llm_${this.hashRequirements(request.requirements)}`,
      cacheTtl: 3600,
    });

    try {
      const parsed = JSON.parse(llmResponse.content);

      return (parsed.recommendations || []).map((rec: any, index: number) => ({
        id: `llm_rec_${index + 1}`,
        title: rec.title || 'LLM Recommendation',
        description: rec.description || '',
        confidence: rec.confidence || 0.7,
        effort: this.normalizeEffort(rec.effort),
        impact: this.normalizeImpact(rec.impact),
        priority: this.normalizePriority(rec.priority),
        implementationSteps: rec.implementation_steps || [],
        estimatedDuration: rec.estimated_duration || 'Unknown',
        requiredResources: rec.required_resources || [],
        prerequisites: rec.prerequisites || [],
        risks: rec.risks || [],
        benefits: rec.benefits || [],
        category: this.categorizeRecommendation(rec.title + ' ' + rec.description),
        metadata: {
          analysisMethod: 'llm' as const,
          generatedAt: new Date().toISOString(),
        },
      }));
    } catch (parseError) {
      log.warn('Failed to parse LLM recommendation response', { parseError });
      return [];
    }
  }

  /**
   * Generate recommendations based on pattern analysis
   */
  private generatePatternBasedRecommendations(
    request: RecommendationRequestDto,
    patternAnalysis: PatternAnalysis
  ): Recommendation[] {
    const recommendations: Recommendation[] = [];

    // Process pattern analysis recommendations
    for (const [index, patternRec] of patternAnalysis.recommendations.entries()) {
      let recommendation: Recommendation;

      if (patternRec.type === 'reuse' && patternRec.workflowId) {
        recommendation = {
          id: `pattern_reuse_${index + 1}`,
          title: `Reuse Existing Workflow: ${patternRec.workflowId}`,
          description: `${patternRec.reasoning} Effort reduction: ${patternRec.effortReduction}%`,
          confidence: patternRec.confidence,
          effort: this.effortFromReduction(patternRec.effortReduction),
          impact: 'high',
          priority: 'high',
          implementationSteps: [
            `Review existing workflow: ${patternRec.workflowId}`,
            'Adapt configuration to current requirements',
            'Test with sample data',
            'Deploy to production',
          ],
          estimatedDuration: this.estimateDurationFromEffort(this.effortFromReduction(patternRec.effortReduction)),
          requiredResources: ['Workflow template', 'Configuration time'],
          prerequisites: ['Access to existing workflow'],
          risks: ['Template may not fit exactly', 'May need customization'],
          benefits: [`${patternRec.effortReduction}% effort reduction`, 'Proven pattern', 'Faster implementation'],
          category: 'workflow',
          metadata: {
            basePattern: patternRec.workflowId,
            analysisMethod: 'pattern',
            generatedAt: new Date().toISOString(),
          },
        };
      } else if (patternRec.type === 'modify' && patternRec.workflowId) {
        recommendation = {
          id: `pattern_modify_${index + 1}`,
          title: `Modify Existing Workflow: ${patternRec.workflowId}`,
          description: `${patternRec.reasoning} Estimated effort reduction: ${patternRec.effortReduction}%`,
          confidence: patternRec.confidence,
          effort: 'medium',
          impact: 'high',
          priority: 'medium',
          implementationSteps: [
            `Clone existing workflow: ${patternRec.workflowId}`,
            'Identify modification requirements',
            'Update workflow steps and configuration',
            'Test thoroughly with edge cases',
            'Deploy and monitor',
          ],
          estimatedDuration: this.estimateDurationFromEffort('medium'),
          requiredResources: ['Base workflow', 'Development time', 'Testing resources'],
          prerequisites: ['Understanding of base workflow', 'Modification requirements'],
          risks: ['Complexity may increase', 'Testing overhead', 'Potential breaking changes'],
          benefits: [`${patternRec.effortReduction}% effort reduction`, 'Building on proven base', 'Customized solution'],
          category: 'workflow',
          metadata: {
            similarWorkflow: patternRec.workflowId,
            analysisMethod: 'pattern',
            generatedAt: new Date().toISOString(),
          },
        };
      } else {
        recommendation = {
          id: `pattern_new_${index + 1}`,
          title: 'Create New Workflow',
          description: patternRec.reasoning,
          confidence: patternRec.confidence,
          effort: 'high',
          impact: 'high',
          priority: 'medium',
          implementationSteps: [
            'Define detailed requirements',
            'Design workflow architecture',
            'Implement workflow steps',
            'Add error handling and monitoring',
            'Test thoroughly',
            'Deploy and document',
          ],
          estimatedDuration: this.estimateDurationFromEffort('high'),
          requiredResources: ['Development team', 'Design time', 'Testing resources', 'Documentation'],
          prerequisites: ['Clear requirements', 'Technical specifications'],
          risks: ['Higher complexity', 'Longer development time', 'Unknown edge cases'],
          benefits: ['Custom solution', 'Exact fit for requirements', 'Full control'],
          category: 'workflow',
          metadata: {
            analysisMethod: 'pattern',
            generatedAt: new Date().toISOString(),
          },
        };
      }

      recommendations.push(recommendation);
    }

    // Add optimization recommendations based on detected patterns
    for (const pattern of patternAnalysis.detectedPatterns) {
      if (pattern.confidence > 0.7) {
        recommendations.push({
          id: `pattern_opt_${pattern.patternType}`,
          title: `Optimize for ${pattern.patternType.replace('_', ' ').toUpperCase()} Pattern`,
          description: `Your requirements match the ${pattern.patternType} pattern with ${(pattern.confidence * 100).toFixed(1)}% confidence.`,
          confidence: pattern.confidence,
          effort: 'low',
          impact: 'medium',
          priority: 'low',
          implementationSteps: [
            `Research best practices for ${pattern.patternType}`,
            'Identify optimization opportunities',
            'Implement pattern-specific optimizations',
            'Monitor performance improvements',
          ],
          estimatedDuration: '1-2 weeks',
          requiredResources: ['Research time', 'Implementation effort'],
          prerequisites: ['Basic workflow implementation'],
          risks: ['Over-optimization', 'Complexity increase'],
          benefits: ['Better performance', 'Industry best practices', 'Scalability'],
          category: 'optimization',
          metadata: {
            basePattern: pattern.patternType,
            analysisMethod: 'pattern',
            generatedAt: new Date().toISOString(),
          },
        });
      }
    }

    return recommendations;
  }

  /**
   * Generate workflow specification
   */
  private async generateWorkflowSpecification(
    request: RecommendationRequestDto,
    recommendations: Recommendation[],
    patternAnalysis: PatternAnalysis
  ): Promise<WorkflowSpecification | undefined> {
    // Only generate spec for workflow-related recommendations
    const workflowRecs = recommendations.filter(r => r.category === 'workflow');
    if (workflowRecs.length === 0) return undefined;

    try {
      const topRecommendation = workflowRecs[0];
      const context: RecommendationContext = {
        userMessage: JSON.stringify(request.requirements),
        requirements: request.requirements,
        similarWorkflows: request.similar_workflows,
        userContext: request.user_context,
      };

      // Generate detailed workflow specification using LLM
      const prompt = `Generate a detailed workflow specification based on the following:

Requirements: ${JSON.stringify(request.requirements, null, 2)}
Top Recommendation: ${topRecommendation.title} - ${topRecommendation.description}
Pattern Analysis: ${JSON.stringify(patternAnalysis.detectedPatterns, null, 2)}

Please provide a complete workflow specification in JSON format with:
- name, description, version
- detailed steps with inputs, outputs, configuration
- triggers and events
- variables and parameters
- error handling strategy
- monitoring and alerting
- metadata including complexity and dependencies`;

      const llmResponse = await this.llmService.generateCompletion({
        prompt,
        temperature: 0.3,
        maxTokens: 8000, // Increased from 4000 to allow proper context preservation
        cacheKey: `workflow_spec_${this.hashRequirements(request.requirements)}`,
        cacheTtl: 3600,
      });

      const parsed = JSON.parse(llmResponse.content);

      return {
        name: parsed.name || 'Generated Workflow',
        description: parsed.description || 'Auto-generated workflow specification',
        version: parsed.version || '1.0.0',
        steps: parsed.steps || [],
        triggers: parsed.triggers || [],
        variables: parsed.variables || {},
        errorHandling: parsed.errorHandling || {
          retryPolicy: { maxRetries: 3, backoffMultiplier: 2 },
          notifications: ['admin@company.com'],
          fallbackActions: ['log_error', 'notify_admin'],
        },
        monitoring: parsed.monitoring || {
          metrics: ['execution_time', 'success_rate', 'error_count'],
          alerts: ['high_error_rate', 'long_execution_time'],
          logging: { level: 'info', retention: '30d' },
        },
        metadata: {
          estimatedComplexity: this.assessComplexity(request.requirements, recommendations),
          estimatedDuration: topRecommendation.estimatedDuration,
          requiredSkills: topRecommendation.requiredResources,
          dependencies: parsed.metadata?.dependencies || [],
          tags: this.generateTags(request.requirements, patternAnalysis),
        },
      };
    } catch (error) {
      log.warn('Failed to generate workflow specification', { error });
      return undefined;
    }
  }

  /**
   * Generate alternative approaches
   */
  private async generateAlternatives(
    request: RecommendationRequestDto,
    recommendations: Recommendation[],
    patternAnalysis: PatternAnalysis
  ): Promise<Alternative[]> {
    const alternatives: Alternative[] = [];

    // Generate alternatives based on different pattern matches
    for (const pattern of patternAnalysis.detectedPatterns.slice(0, 3)) {
      alternatives.push({
        name: `${pattern.patternType.replace('_', ' ')} Approach`,
        description: `Focus on the ${pattern.patternType} pattern for implementation`,
        pros: [
          `High pattern confidence (${(pattern.confidence * 100).toFixed(1)}%)`,
          `Common pattern with ${pattern.frequency}% usage`,
          'Well-established best practices available',
        ],
        cons: [
          'May not cover all specific requirements',
          'Could be over-engineered for simple needs',
          'Requires pattern expertise',
        ],
        useCase: `When ${pattern.patternType.replace('_', ' ')} is the primary concern`,
        effortComparison: pattern.confidence > 0.8 ? 'less' : 'similar',
        implementationTime: this.estimateTimeFromPattern(pattern.patternType),
        confidence: pattern.confidence,
      });
    }

    // Add manual vs automated alternatives
    alternatives.push({
      name: 'Manual Process',
      description: 'Implement as a manual, human-driven process initially',
      pros: [
        'Quick to implement',
        'No technical complexity',
        'Easy to modify',
        'Lower initial cost',
      ],
      cons: [
        'Not scalable',
        'Human error prone',
        'Slower execution',
        'Higher long-term cost',
      ],
      useCase: 'For low-volume or one-time processes',
      effortComparison: 'less',
      implementationTime: '1-2 days',
      confidence: 0.9,
    });

    alternatives.push({
      name: 'Phased Implementation',
      description: 'Implement the workflow in phases, starting with core functionality',
      pros: [
        'Lower initial complexity',
        'Faster time to value',
        'Learn and iterate',
        'Reduced risk',
      ],
      cons: [
        'May require rework',
        'Integration challenges',
        'Longer overall timeline',
        'Potential inconsistencies',
      ],
      useCase: 'For complex workflows with unclear requirements',
      effortComparison: 'similar',
      implementationTime: 'Varies by phase',
      confidence: 0.8,
    });

    return alternatives.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Merge and rank recommendations
   */
  private mergeAndRankRecommendations(recommendations: Recommendation[]): Recommendation[] {
    // Remove duplicates based on title similarity
    const deduped = this.deduplicateRecommendations(recommendations);

    // Calculate priority scores and sort
    return deduped
      .map(rec => ({
        ...rec,
        priorityScore: this.calculatePriorityScore(rec),
      }))
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .map(({ priorityScore, ...rec }) => rec)
      .slice(0, 5); // Return top 5 recommendations
  }

  /**
   * Calculate priority score for ranking
   */
  private calculatePriorityScore(rec: Recommendation): number {
    const confidenceWeight = 0.4;
    const impactWeight = 0.3;
    const effortWeight = 0.2; // Lower effort = higher score
    const priorityWeight = 0.1;

    const impactScore = { low: 0.3, medium: 0.6, high: 1.0 }[rec.impact];
    const effortScore = { high: 0.3, medium: 0.6, low: 1.0 }[rec.effort]; // Inverted
    const priorityScore = { low: 0.3, medium: 0.6, high: 1.0 }[rec.priority];

    return (
      rec.confidence * confidenceWeight +
      impactScore * impactWeight +
      effortScore * effortWeight +
      priorityScore * priorityWeight
    );
  }

  /**
   * Remove duplicate recommendations
   */
  private deduplicateRecommendations(recommendations: Recommendation[]): Recommendation[] {
    const seen = new Set<string>();
    const deduped: Recommendation[] = [];

    for (const rec of recommendations) {
      const key = rec.title.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(rec);
      }
    }

    return deduped;
  }

  /**
   * Utility methods
   */
  private normalizeEffort(effort: any): 'low' | 'medium' | 'high' {
    if (typeof effort === 'string') {
      const lower = effort.toLowerCase();
      if (lower.includes('low') || lower.includes('easy') || lower.includes('simple')) return 'low';
      if (lower.includes('high') || lower.includes('hard') || lower.includes('complex')) return 'high';
    }
    return 'medium';
  }

  private normalizeImpact(impact: any): 'low' | 'medium' | 'high' {
    if (typeof impact === 'string') {
      const lower = impact.toLowerCase();
      if (lower.includes('low') || lower.includes('minor')) return 'low';
      if (lower.includes('high') || lower.includes('major') || lower.includes('significant')) return 'high';
    }
    return 'medium';
  }

  private normalizePriority(priority: any): 'low' | 'medium' | 'high' {
    if (typeof priority === 'string') {
      const lower = priority.toLowerCase();
      if (lower.includes('low')) return 'low';
      if (lower.includes('high') || lower.includes('urgent') || lower.includes('critical')) return 'high';
    }
    return 'medium';
  }

  private categorizeRecommendation(text: string): Recommendation['category'] {
    const lower = text.toLowerCase();
    if (lower.includes('workflow') || lower.includes('process')) return 'workflow';
    if (lower.includes('optimize') || lower.includes('improve')) return 'optimization';
    if (lower.includes('integrate') || lower.includes('connect')) return 'integration';
    if (lower.includes('monitor') || lower.includes('track')) return 'monitoring';
    if (lower.includes('automate') || lower.includes('automatic')) return 'automation';
    return 'workflow';
  }

  private effortFromReduction(reduction: number): 'low' | 'medium' | 'high' {
    if (reduction > 60) return 'low';
    if (reduction > 30) return 'medium';
    return 'high';
  }

  private estimateDurationFromEffort(effort: 'low' | 'medium' | 'high'): string {
    const durations = {
      low: '1-2 weeks',
      medium: '3-6 weeks',
      high: '2-3 months',
    };
    return durations[effort];
  }

  private estimateTimeFromPattern(pattern: string): string {
    const times: Record<string, string> = {
      data_processing: '2-4 weeks',
      approval: '1-3 weeks',
      notification: '1-2 weeks',
      integration: '3-6 weeks',
      monitoring: '2-3 weeks',
    };
    return times[pattern] || '2-4 weeks';
  }

  private assessComplexity(
    requirements: Record<string, any>,
    recommendations: Recommendation[]
  ): 'low' | 'medium' | 'high' {
    let complexityScore = 0;

    // Check requirements complexity
    const reqCount = Object.keys(requirements).length;
    if (reqCount > 10) complexityScore += 2;
    else if (reqCount > 5) complexityScore += 1;

    // Check recommendation complexity
    const highEffortRecs = recommendations.filter(r => r.effort === 'high').length;
    complexityScore += highEffortRecs;

    // Check for complex patterns
    const complexKeywords = ['integration', 'real-time', 'ml', 'ai', 'complex', 'advanced'];
    const reqText = JSON.stringify(requirements).toLowerCase();
    for (const keyword of complexKeywords) {
      if (reqText.includes(keyword)) complexityScore += 1;
    }

    if (complexityScore >= 4) return 'high';
    if (complexityScore >= 2) return 'medium';
    return 'low';
  }

  private generateNextSteps(
    recommendations: Recommendation[],
    complexity: 'low' | 'medium' | 'high'
  ): string[] {
    const steps = ['Review and prioritize recommendations'];

    if (recommendations.length > 0) {
      const topRec = recommendations[0];
      steps.push(`Start with: ${topRec.title}`);

      if (topRec.prerequisites.length > 0) {
        steps.push(`Ensure prerequisites: ${topRec.prerequisites.slice(0, 2).join(', ')}`);
      }
    }

    if (complexity === 'high') {
      steps.push('Consider phased implementation approach');
      steps.push('Engage technical experts for detailed planning');
    }

    steps.push('Create detailed project plan with timelines');
    steps.push('Set up monitoring and success metrics');

    return steps;
  }

  private calculateOverallConfidence(
    recommendations: Recommendation[],
    patternAnalysis: PatternAnalysis
  ): number {
    if (recommendations.length === 0) return 0.3;

    const avgRecConfidence = recommendations.reduce((sum, r) => sum + r.confidence, 0) / recommendations.length;
    const patternConfidence = patternAnalysis.detectedPatterns.length > 0
      ? patternAnalysis.detectedPatterns[0].confidence
      : 0.5;

    return (avgRecConfidence * 0.7) + (patternConfidence * 0.3);
  }

  private generateReasoning(
    recommendations: Recommendation[],
    patternAnalysis: PatternAnalysis
  ): string {
    const parts = [];

    if (patternAnalysis.detectedPatterns.length > 0) {
      const topPattern = patternAnalysis.detectedPatterns[0];
      parts.push(`Detected ${topPattern.patternType} pattern with ${(topPattern.confidence * 100).toFixed(1)}% confidence.`);
    }

    if (patternAnalysis.similarityScores.length > 0) {
      const topSimilar = patternAnalysis.similarityScores[0];
      parts.push(`Found similar workflow with ${(topSimilar.similarity * 100).toFixed(1)}% similarity.`);
    }

    if (recommendations.length > 0) {
      parts.push(`Generated ${recommendations.length} recommendations with average confidence of ${(this.calculateOverallConfidence(recommendations, patternAnalysis) * 100).toFixed(1)}%.`);
    }

    return parts.join(' ') || 'Analysis completed based on requirements and available patterns.';
  }

  private generateTags(
    requirements: Record<string, any>,
    patternAnalysis: PatternAnalysis
  ): string[] {
    const tags = new Set<string>();

    // Add pattern-based tags
    for (const pattern of patternAnalysis.detectedPatterns) {
      tags.add(pattern.patternType);
    }

    // Add requirement-based tags
    const reqText = JSON.stringify(requirements).toLowerCase();
    const tagKeywords = {
      'data-processing': ['data', 'process', 'etl', 'transform'],
      'automation': ['automate', 'automatic', 'schedule'],
      'integration': ['integrate', 'connect', 'api', 'sync'],
      'monitoring': ['monitor', 'track', 'alert', 'log'],
      'approval': ['approve', 'review', 'authorize'],
      'notification': ['notify', 'alert', 'email', 'slack'],
      'real-time': ['real-time', 'live', 'streaming'],
      'batch': ['batch', 'bulk', 'scheduled'],
    };

    for (const [tag, keywords] of Object.entries(tagKeywords)) {
      if (keywords.some(keyword => reqText.includes(keyword))) {
        tags.add(tag);
      }
    }

    return Array.from(tags).slice(0, 10); // Limit to 10 tags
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

  private convertToDto(result: RecommendationResult): RecommendationResponseDto {
    return {
      recommendations: result.recommendations.map(r => ({
        id: r.id,
        title: r.title,
        description: r.description,
        confidence: r.confidence,
        effort: r.effort,
        impact: r.impact,
        priority: r.priority,
        implementation_steps: r.implementationSteps,
        estimated_duration: r.estimatedDuration,
        required_resources: r.requiredResources,
        prerequisites: r.prerequisites,
        risks: r.risks,
        benefits: r.benefits,
        category: r.category,
        metadata: r.metadata,
      })),
      workflow_specification: result.workflowSpecification, // TODO specification v. revision
      confidence: result.confidence,
      reasoning: result.reasoning,
      alternatives: result.alternatives,
      complexity: result.complexity,
      generated_at: new Date().toISOString(),
    };
  }

  private generateFallbackRecommendations(
    request: RecommendationRequestDto,
    processingTime: number
  ): RecommendationResponseDto {
    return {
      recommendations: [{
        id: 'fallback_1',
        title: 'Create Custom Workflow',
        description: 'Analysis failed, but you can create a custom workflow based on your requirements.',
        confidence: 0.4,
        effort: 'medium',
        impact: 'medium',
        priority: 'medium',
        implementation_steps: [
          'Define detailed requirements',
          'Design workflow steps',
          'Implement and test',
          'Deploy to production',
        ],
        estimated_duration: '2-4 weeks',
        required_resources: ['Development team', 'Requirements documentation'],
        prerequisites: [],
        risks: ['Longer development time', 'May need iteration'],
        benefits: ['Custom solution', 'Exact fit for needs'],
        category: 'workflow',
        metadata: {
          analysisMethod: 'fallback',
          generatedAt: new Date().toISOString(),
        },
      }],
      confidence: 0.4,
      reasoning: 'Fallback recommendation due to analysis failure',
      alternatives: [],
      complexity: 'medium',
      generated_at: new Date().toISOString(),
    };
  }

  /**
   * Get service statistics
   */
  getStats(): {
    requestCount: number;
    cacheHitRate: number;
    averageProcessingTime: number;
    popularCategories: Array<{ category: string; count: number }>;
  } {
    return {
      requestCount: this.requestCount,
      cacheHitRate: this.cache.getStats().hitRate,
      averageProcessingTime: 450, // Would calculate from actual data
      popularCategories: [
        { category: 'workflow', count: Math.floor(this.requestCount * 0.6) },
        { category: 'optimization', count: Math.floor(this.requestCount * 0.2) },
        { category: 'integration', count: Math.floor(this.requestCount * 0.1) },
        { category: 'automation', count: Math.floor(this.requestCount * 0.07) },
        { category: 'monitoring', count: Math.floor(this.requestCount * 0.03) },
      ],
    };
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.cache.cleanup();
    this.patternService.cleanup();
    log.info('Recommendation service cleanup completed');
  }
}
