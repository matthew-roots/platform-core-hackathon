/**
 * Knowledge Loader Service
 * 
 * Loads and provides access to knowledge base files for the intelligence system
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import log from 'encore.dev/log';

export interface KnowledgeContent {
  systemIntegratorGuide?: string;
  workflowPatterns?: any[];
  bestPractices?: string[];
}

export class KnowledgeLoaderService {
  private static instance: KnowledgeLoaderService;
  private knowledgeContent: KnowledgeContent = {};
  private loaded = false;

  private constructor() {}

  static getInstance(): KnowledgeLoaderService {
    if (!KnowledgeLoaderService.instance) {
      KnowledgeLoaderService.instance = new KnowledgeLoaderService();
    }
    return KnowledgeLoaderService.instance;
  }

  /**
   * Load knowledge files from the knowledge directory
   */
  async loadKnowledge(): Promise<void> {
    if (this.loaded) {
      return;
    }

    try {
      // Load the System Integrator Workflow Guide
      const guidePath = path.join(
        __dirname,
        '..',
        'knowledge',
        'system-integrator-workflow-guide.md'
      );
      
      try {
        const guideContent = await fs.readFile(guidePath, 'utf-8');
        this.knowledgeContent.systemIntegratorGuide = guideContent;
        log.info('📚 Successfully loaded System Integrator Workflow Guide', {
          size: guideContent.length,
          path: guidePath
        });
      } catch (error) {
        log.warn('⚠️ Could not load System Integrator Workflow Guide', {
          error: error instanceof Error ? error.message : String(error),
          path: guidePath
        });
      }

      // Extract workflow patterns from the guide
      if (this.knowledgeContent.systemIntegratorGuide) {
        this.knowledgeContent.workflowPatterns = this.extractWorkflowPatterns(
          this.knowledgeContent.systemIntegratorGuide
        );
        this.knowledgeContent.bestPractices = this.extractBestPractices(
          this.knowledgeContent.systemIntegratorGuide
        );
      }

      this.loaded = true;
      log.info('✅ Knowledge base loaded successfully', {
        hasGuide: !!this.knowledgeContent.systemIntegratorGuide,
        patternCount: this.knowledgeContent.workflowPatterns?.length || 0,
        bestPracticeCount: this.knowledgeContent.bestPractices?.length || 0,
      });
    } catch (error) {
      log.error('❌ Failed to load knowledge base', {
        error: error instanceof Error ? error.message : String(error),
      });
      // Don't throw - allow system to work without knowledge base
      this.loaded = true;
    }
  }

  /**
   * Extract workflow patterns from the guide
   */
  private extractWorkflowPatterns(content: string): any[] {
    const patterns = [];
    
    // Extract File Processing Pipeline pattern
    if (content.includes('Pattern: File Processing Pipeline')) {
      patterns.push({
        patternId: 'file-processing-pipeline',
        name: 'File Processing Pipeline',
        description: 'Complete file processing with validation, extraction, transformation, and error handling',
        category: 'data-processing',
        specification: {
          states: [
            {
              name: 'ValidateFile',
              type: 'operation',
              actionMode: 'sequential',
              actions: [
                { functionRef: 'checkExtension' },
                { functionRef: 'verifySize' },
                { functionRef: 'validateFormat' }
              ],
              transition: 'ExtractData',
              onErrors: [{
                errorRef: 'ValidationError',
                transition: 'HandleError'
              }]
            },
            {
              name: 'ExtractData',
              type: 'operation',
              actions: [{ functionRef: 'documentExtraction' }],
              transition: 'TransformData'
            },
            {
              name: 'TransformData',
              type: 'operation',
              actions: [{ functionRef: 'transformData' }],
              transition: 'StoreResults'
            },
            {
              name: 'StoreResults',
              type: 'parallel',
              branches: [
                {
                  name: 'SaveFile',
                  actions: [{ functionRef: 'fileStep' }]
                },
                {
                  name: 'QueueProcessing',
                  actions: [{ functionRef: 'workItem' }]
                }
              ],
              end: true
            },
            {
              name: 'HandleError',
              type: 'operation',
              actions: [
                { functionRef: 'logFailure' },
                { functionRef: 'moveToErrorFolder' },
                { functionRef: 'sendNotification' }
              ],
              end: true
            }
          ]
        },
        applicability: 0,
        requiredCapabilities: ['file-handling', 'data-extraction', 'error-handling']
      });
    }

    // Extract Multi-System Integration pattern
    if (content.includes('Pattern: Multi-System Integration')) {
      patterns.push({
        patternId: 'multi-system-integration',
        name: 'Multi-System Integration',
        description: 'Parallel integration with multiple external systems',
        category: 'integration',
        specification: {
          states: [
            {
              name: 'ParallelDataGather',
              type: 'parallel',
              branches: [
                {
                  name: 'QueryCRM',
                  actions: [{ functionRef: 'queryCRM' }]
                },
                {
                  name: 'CheckInventory',
                  actions: [{ functionRef: 'checkInventory' }]
                },
                {
                  name: 'GetPricing',
                  actions: [{ functionRef: 'getPricing' }]
                }
              ],
              transition: 'ProcessBusinessLogic'
            },
            {
              name: 'ProcessBusinessLogic',
              type: 'operation',
              actions: [{ functionRef: 'applyBusinessRules' }],
              transition: 'UpdateSystems'
            },
            {
              name: 'UpdateSystems',
              type: 'operation',
              actionMode: 'sequential',
              actions: [
                { functionRef: 'updateCRM' },
                { functionRef: 'createOrder' },
                { functionRef: 'sendConfirmation' }
              ],
              end: true
            }
          ]
        },
        applicability: 0,
        requiredCapabilities: ['api-integration', 'parallel-processing', 'data-aggregation']
      });
    }

    // Extract Approval Workflow pattern
    if (content.includes('Pattern: Approval Workflow')) {
      patterns.push({
        patternId: 'approval-workflow',
        name: 'Approval Workflow with Routing',
        description: 'Multi-level approval process with amount-based routing',
        category: 'approval',
        specification: {
          states: [
            {
              name: 'ValidateSubmission',
              type: 'operation',
              actions: [{ functionRef: 'validateInput' }],
              transition: 'CheckRules'
            },
            {
              name: 'CheckRules',
              type: 'operation',
              actions: [{ functionRef: 'applyBusinessRules' }],
              transition: 'RouteByAmount'
            },
            {
              name: 'RouteByAmount',
              type: 'switch',
              dataConditions: [
                {
                  condition: '${ .amount < 1000 }',
                  name: 'SmallAmount',
                  transition: 'AutoApprove'
                },
                {
                  condition: '${ .amount >= 1000 and .amount < 5000 }',
                  name: 'MediumAmount',
                  transition: 'ManagerApproval'
                },
                {
                  condition: '${ .amount >= 5000 }',
                  name: 'LargeAmount',
                  transition: 'ExecutiveApproval'
                }
              ],
              defaultCondition: {
                transition: 'ManagerApproval'
              }
            },
            {
              name: 'AutoApprove',
              type: 'operation',
              actions: [{ functionRef: 'autoApprove' }],
              transition: 'UpdateRecords'
            },
            {
              name: 'ManagerApproval',
              type: 'callback',
              action: { functionRef: 'requestManagerApproval' },
              eventRef: 'approvalResponse',
              timeout: 'PT48H',
              transition: 'ProcessDecision'
            },
            {
              name: 'ExecutiveApproval',
              type: 'callback',
              action: { functionRef: 'requestExecutiveApproval' },
              eventRef: 'approvalResponse',
              timeout: 'PT72H',
              transition: 'ProcessDecision'
            },
            {
              name: 'ProcessDecision',
              type: 'switch',
              dataConditions: [
                {
                  condition: '${ .approval.status == "approved" }',
                  transition: 'UpdateRecords'
                },
                {
                  condition: '${ .approval.status == "rejected" }',
                  transition: 'NotifyRejection'
                }
              ]
            },
            {
              name: 'UpdateRecords',
              type: 'operation',
              actions: [{ functionRef: 'updateRecords' }],
              transition: 'SendNotification'
            },
            {
              name: 'NotifyRejection',
              type: 'operation',
              actions: [{ functionRef: 'sendRejectionNotice' }],
              end: true
            },
            {
              name: 'SendNotification',
              type: 'operation',
              actions: [{ functionRef: 'sendApprovalNotice' }],
              end: true
            }
          ]
        },
        applicability: 0,
        requiredCapabilities: ['approval', 'callback', 'conditional-routing', 'timeout-handling']
      });
    }

    return patterns;
  }

  /**
   * Extract best practices from the guide
   */
  private extractBestPractices(content: string): string[] {
    const practices = [];

    // Extract from Best Practices section
    const bestPracticesMatch = content.match(/### Flow Design Principles[\s\S]*?(?=\n###|\n##|$)/);
    if (bestPracticesMatch) {
      const lines = bestPracticesMatch[0].split('\n');
      for (const line of lines) {
        if (line.match(/^\d+\.\s+\*\*/)) {
          practices.push(line.replace(/^\d+\.\s+\*\*/, '').replace(/\*\*:.*/, '').trim());
        }
      }
    }

    // Add security best practices
    practices.push(
      'Store all secrets in Vaults, never in code or configuration files',
      'Use credential steps for runtime secret injection',
      'Implement proper error handling with Try blocks for risky operations',
      'Use subflows to group related logic (5-10 steps maximum)',
      'Enable selective logging - disable DEBUG level in production',
      'Implement approval workflows for sensitive operations',
      'Use parallel processing for independent operations to improve performance',
      'Version control workflows with proper branching strategies',
      'Document workflow intent with descriptive step and variable names',
      'Test workflows incrementally during development'
    );

    return practices;
  }

  /**
   * Get the complete system integrator guide
   */
  getSystemIntegratorGuide(): string | undefined {
    return this.knowledgeContent.systemIntegratorGuide;
  }

  /**
   * Get workflow patterns
   */
  getWorkflowPatterns(): any[] {
    return this.knowledgeContent.workflowPatterns || [];
  }

  /**
   * Get best practices
   */
  getBestPractices(): string[] {
    return this.knowledgeContent.bestPractices || [];
  }

  /**
   * Get relevant context for a specific topic
   */
  getRelevantContext(topic: string): string {
    const contexts: string[] = [];
    
    const guide = this.knowledgeContent.systemIntegratorGuide;
    if (!guide) {
      return '';
    }

    // Extract relevant sections based on topic keywords
    const topicLower = topic.toLowerCase();
    
    // Step types
    if (topicLower.includes('step') || topicLower.includes('trigger') || topicLower.includes('evaluate')) {
      const stepTypesMatch = guide.match(/## Step Types Reference[\s\S]*?(?=\n---|\n## |$)/);
      if (stepTypesMatch) {
        contexts.push(stepTypesMatch[0]);
      }
    }

    // Variables
    if (topicLower.includes('variable') || topicLower.includes('environment') || topicLower.includes('config')) {
      const variablesMatch = guide.match(/## Variable Management[\s\S]*?(?=\n---|\n## |$)/);
      if (variablesMatch) {
        contexts.push(variablesMatch[0]);
      }
    }

    // Security
    if (topicLower.includes('security') || topicLower.includes('secret') || topicLower.includes('vault') || topicLower.includes('credential')) {
      const securityMatch = guide.match(/## Security & Governance[\s\S]*?(?=\n---|\n## |$)/);
      if (securityMatch) {
        contexts.push(securityMatch[0]);
      }
    }

    // Integration
    if (topicLower.includes('integration') || topicLower.includes('api') || topicLower.includes('openapi') || topicLower.includes('swagger')) {
      const integrationMatch = guide.match(/## Integration Patterns[\s\S]*?(?=\n---|\n## |$)/);
      if (integrationMatch) {
        contexts.push(integrationMatch[0]);
      }
    }

    // Debugging
    if (topicLower.includes('debug') || topicLower.includes('log') || topicLower.includes('troubleshoot')) {
      const debugMatch = guide.match(/## Debugging & Operations[\s\S]*?(?=\n---|\n## |$)/);
      if (debugMatch) {
        contexts.push(debugMatch[0]);
      }
    }

    // Flow organization
    if (topicLower.includes('subflow') || topicLower.includes('try') || topicLower.includes('catch') || topicLower.includes('error') || topicLower.includes('exception')) {
      const flowOrgMatch = guide.match(/## Flow Organization Patterns[\s\S]*?(?=\n---|\n## |$)/);
      if (flowOrgMatch) {
        contexts.push(flowOrgMatch[0]);
      }
    }

    // Decision trees
    if (topicLower.includes('decision') || topicLower.includes('when') || topicLower.includes('which')) {
      const decisionMatch = guide.match(/## Decision Trees[\s\S]*?(?=\n---|\n## |$)/);
      if (decisionMatch) {
        contexts.push(decisionMatch[0]);
      }
    }

    return contexts.join('\n\n---\n\n');
  }

  /**
   * Search for specific information in the knowledge base
   */
  searchKnowledge(query: string): string[] {
    const results: string[] = [];
    const guide = this.knowledgeContent.systemIntegratorGuide;
    
    if (!guide) {
      return results;
    }

    const queryLower = query.toLowerCase();
    const lines = guide.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(queryLower)) {
        // Get context around the match (5 lines before and after)
        const start = Math.max(0, i - 5);
        const end = Math.min(lines.length, i + 6);
        const context = lines.slice(start, end).join('\n');
        results.push(context);
      }
    }

    return results;
  }
}

export const knowledgeLoader = KnowledgeLoaderService.getInstance();