/**
 * Entity Extractor
 * Extracts structured entities from natural language text using patterns and LLM assistance
 */

import { getLLMClient, type LLMRequest } from '../utils/llm-client';
import { PromptTemplates } from './prompt-templates';
import log from 'encore.dev/log';

export interface ExtractedEntity {
  type: string;
  value: string;
  confidence: number;
  start?: number;
  end?: number;
  metadata?: Record<string, any>;
}

export interface EntityExtractionResult {
  entities: ExtractedEntity[];
  workflowEntities: {
    workflowType?: string;
    processName?: string;
    dataSources: string[];
    outputs: string[];
    frequency?: string;
    priority?: string;
  };
  businessEntities: {
    department?: string;
    stakeholders: string[];
    budgetRange?: string;
    timeline?: string;
    complianceRequirements: string[];
  };
  technicalEntities: {
    systems: string[];
    technologies: string[];
    integrations: string[];
    performanceRequirements: string[];
  };
  temporalEntities: {
    startDate?: string;
    endDate?: string;
    milestones: string[];
    deadlines: string[];
  };
  quantitativeEntities: {
    volumes: Record<string, string>;
    thresholds: Record<string, string>;
    targets: Record<string, string>;
  };
  confidence: number;
  processingTime: number;
}

export class EntityExtractor {
  private llmClient = getLLMClient();
  private entityPatterns: Map<string, RegExp[]>;

  constructor() {
    this.initializePatterns();
  }

  /**
   * Initialize regex patterns for common entity types
   */
  private initializePatterns(): void {
    this.entityPatterns = new Map([
      ['email', [
        /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g
      ]],
      ['phone', [
        /\b(\+?1[-.\s]?)?(\(?[0-9]{3}\)?[-.\s]?)?[0-9]{3}[-.\s]?[0-9]{4}\b/g
      ]],
      ['date', [
        /\b\d{1,2}\/\d{1,2}\/\d{4}\b/g,
        /\b\d{4}-\d{2}-\d{2}\b/g,
        /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}\b/gi,
        /\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/gi
      ]],
      ['time', [
        /\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM|am|pm)?\b/g,
        /\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)\b/g
      ]],
      ['currency', [
        /\$[\d,]+(?:\.\d{2})?/g,
        /\b\d+(?:,\d{3})*(?:\.\d{2})?\s*(?:dollars?|USD|usd)\b/gi,
        /\b(?:dollars?\s+)?\d+(?:,\d{3})*(?:\.\d{2})?\b/g
      ]],
      ['percentage', [
        /\b\d+(?:\.\d+)?%/g,
        /\b\d+(?:\.\d+)?\s*percent/gi
      ]],
      ['frequency', [
        /\b(?:daily|weekly|monthly|quarterly|annually|yearly|hourly|minutely)\b/gi,
        /\bevery\s+(?:\d+\s+)?(?:day|week|month|quarter|year|hour|minute)s?\b/gi,
        /\bonce\s+(?:a|per)\s+(?:day|week|month|quarter|year|hour|minute)\b/gi
      ]],
      ['priority', [
        /\b(?:high|low|medium|urgent|critical|normal|low)\s+priority\b/gi,
        /\bpriority\s*:\s*(?:high|low|medium|urgent|critical|normal)\b/gi,
        /\b(?:urgent|critical|important|high|medium|low)\b/gi
      ]],
      ['technology', [
        /\b(?:API|REST|GraphQL|SQL|NoSQL|MongoDB|PostgreSQL|MySQL|Redis|Kafka|Docker|Kubernetes|AWS|Azure|GCP|Git|Jenkins|Python|JavaScript|Java|Node\.js|React|Angular|Vue\.js)\b/gi
      ]],
      ['file_format', [
        /\b(?:CSV|JSON|XML|YAML|Excel|PDF|Word|PowerPoint|PNG|JPG|JPEG|GIF|MP4|AVI|ZIP|TAR|GZ)\b/gi,
        /\.\w{2,4}\b/g
      ]],
      ['workflow_type', [
        /\b(?:approval|notification|data\s+processing|integration|automation|reporting|monitoring|backup|deployment|testing)\s*(?:workflow|process)?\b/gi,
        /\b(?:ETL|ELT|CI\/CD|data\s+pipeline|batch\s+processing|real-time\s+processing)\b/gi
      ]],
      ['system_name', [
        /\b(?:CRM|ERP|HR|HRIS|HRM|CMS|LMS|SCM|WMS|TMS|POS|PMS|ATS|ITSM|BPM|ECM|DAM|PLM|QMS|GRC|MRP|SFA|CPQ|CLM|EPM|FPM|APM|PPM|BCM|MDM|PIM|CDM|DMP|DSP|SSP|DXP|CXP|CDP|CEP|CMP|MA|AB|BI|ETL|EAI|ESB|SOA|API|SDK|IDE|CI|CD|QA|UAT|SIT|PROD|DEV|TEST|STAGE|DEMO)\b/gi
      ]],
      ['department', [
        /\b(?:finance|accounting|HR|human\s+resources|IT|information\s+technology|marketing|sales|operations|legal|compliance|procurement|supply\s+chain|customer\s+service|support|R&D|research|development|engineering|quality\s+assurance|QA|security|administration|executive|management)\b/gi
      ]],
      ['role_title', [
        /\b(?:manager|director|VP|vice\s+president|CEO|CTO|CIO|CFO|COO|CHRO|analyst|specialist|coordinator|supervisor|lead|senior|junior|associate|assistant|executive|president|officer|head|chief)\b/gi
      ]]
    ]);
  }

  /**
   * Extract entities from text using both pattern matching and LLM assistance
   */
  async extractEntities(
    text: string, 
    domain?: string,
    usePatternMatching: boolean = true,
    useLLM: boolean = true
  ): Promise<EntityExtractionResult> {
    const startTime = Date.now();
    
    try {
      let patternEntities: ExtractedEntity[] = [];
      let llmResult: any = null;

      // Pattern-based extraction
      if (usePatternMatching) {
        patternEntities = this.extractWithPatterns(text);
      }

      // LLM-based extraction
      if (useLLM) {
        try {
          llmResult = await this.extractWithLLM(text, domain);
        } catch (error) {
          log.warn('LLM entity extraction failed, using pattern-based only', { error });
        }
      }

      // Combine and structure results
      const result = this.combineExtractionResults(patternEntities, llmResult, text);
      
      result.processingTime = Date.now() - startTime;
      
      log.info('Entity extraction completed', {
        domain,
        totalEntities: result.entities.length,
        confidence: result.confidence,
        processingTime: result.processingTime,
        usePatternMatching,
        useLLM,
      });

      return result;
    } catch (error) {
      log.error('Entity extraction failed', { error, domain });
      
      return {
        entities: [],
        workflowEntities: {
          dataSources: [],
          outputs: [],
        },
        businessEntities: {
          stakeholders: [],
          complianceRequirements: [],
        },
        technicalEntities: {
          systems: [],
          technologies: [],
          integrations: [],
          performanceRequirements: [],
        },
        temporalEntities: {
          milestones: [],
          deadlines: [],
        },
        quantitativeEntities: {
          volumes: {},
          thresholds: {},
          targets: {},
        },
        confidence: 0,
        processingTime: Date.now() - startTime,
      };
    }
  }

  /**
   * Extract entities using regex patterns
   */
  private extractWithPatterns(text: string): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];

    for (const [entityType, patterns] of this.entityPatterns) {
      for (const pattern of patterns) {
        let match;
        const regex = new RegExp(pattern.source, pattern.flags);
        
        while ((match = regex.exec(text)) !== null) {
          entities.push({
            type: entityType,
            value: match[0].trim(),
            confidence: 0.8, // Pattern-based extraction has high confidence
            start: match.index,
            end: match.index + match[0].length,
            metadata: {
              extractionMethod: 'pattern',
              pattern: pattern.source,
            },
          });
        }
      }
    }

    return entities;
  }

  /**
   * Extract entities using LLM
   */
  private async extractWithLLM(text: string, domain?: string): Promise<any> {
    const prompt = PromptTemplates.getEntityExtractionPrompt(text, domain);
    
    const request: LLMRequest = {
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.1, // Low temperature for consistent extraction
      maxTokens: 8000, // Increased from 2000 to allow proper context preservation
    };

    const response = await this.llmClient.generateCompletion(request);
    
    try {
      return JSON.parse(response.content);
    } catch (parseError) {
      log.warn('Failed to parse LLM entity extraction response', { parseError, content: response.content });
      return null;
    }
  }

  /**
   * Combine pattern-based and LLM-based extraction results
   */
  private combineExtractionResults(
    patternEntities: ExtractedEntity[],
    llmResult: any,
    originalText: string
  ): EntityExtractionResult {
    const allEntities = [...patternEntities];
    
    // Default structure
    const result: EntityExtractionResult = {
      entities: allEntities,
      workflowEntities: {
        dataSources: [],
        outputs: [],
      },
      businessEntities: {
        stakeholders: [],
        complianceRequirements: [],
      },
      technicalEntities: {
        systems: [],
        technologies: [],
        integrations: [],
        performanceRequirements: [],
      },
      temporalEntities: {
        milestones: [],
        deadlines: [],
      },
      quantitativeEntities: {
        volumes: {},
        thresholds: {},
        targets: {},
      },
      confidence: 0.6, // Default confidence
      processingTime: 0,
    };

    // Merge LLM results if available
    if (llmResult) {
      try {
        // Merge workflow entities
        if (llmResult.workflow_entities) {
          result.workflowEntities = {
            workflowType: llmResult.workflow_entities.workflow_type || undefined,
            processName: llmResult.workflow_entities.process_name || undefined,
            dataSources: this.normalizeArray(llmResult.workflow_entities.data_sources),
            outputs: this.normalizeArray(llmResult.workflow_entities.outputs),
            frequency: llmResult.workflow_entities.frequency || undefined,
            priority: llmResult.workflow_entities.priority || undefined,
          };
        }

        // Merge business entities
        if (llmResult.business_entities) {
          result.businessEntities = {
            department: llmResult.business_entities.department || undefined,
            stakeholders: this.normalizeArray(llmResult.business_entities.stakeholders),
            budgetRange: llmResult.business_entities.budget_range || undefined,
            timeline: llmResult.business_entities.timeline || undefined,
            complianceRequirements: this.normalizeArray(llmResult.business_entities.compliance_requirements),
          };
        }

        // Merge technical entities
        if (llmResult.technical_entities) {
          result.technicalEntities = {
            systems: this.normalizeArray(llmResult.technical_entities.systems),
            technologies: this.normalizeArray(llmResult.technical_entities.technologies),
            integrations: this.normalizeArray(llmResult.technical_entities.integrations),
            performanceRequirements: this.normalizeArray(llmResult.technical_entities.performance_requirements),
          };
        }

        // Merge temporal entities
        if (llmResult.temporal_entities) {
          result.temporalEntities = {
            startDate: llmResult.temporal_entities.start_date || undefined,
            endDate: llmResult.temporal_entities.end_date || undefined,
            milestones: this.normalizeArray(llmResult.temporal_entities.milestones),
            deadlines: this.normalizeArray(llmResult.temporal_entities.deadlines),
          };
        }

        // Merge quantitative entities
        if (llmResult.quantitative_entities) {
          result.quantitativeEntities = {
            volumes: llmResult.quantitative_entities.volumes || {},
            thresholds: llmResult.quantitative_entities.thresholds || {},
            targets: llmResult.quantitative_entities.targets || {},
          };
        }

        result.confidence = 0.85; // Higher confidence with LLM results
      } catch (error) {
        log.warn('Error merging LLM extraction results', { error });
      }
    }

    // Deduplicate and enhance pattern entities
    result.entities = this.deduplicateEntities(allEntities);
    
    // Calculate overall confidence based on number and quality of extractions
    const totalExtractions = result.entities.length +
      Object.values(result.workflowEntities).filter(v => v && (Array.isArray(v) ? v.length > 0 : true)).length +
      Object.values(result.businessEntities).filter(v => v && (Array.isArray(v) ? v.length > 0 : true)).length +
      Object.values(result.technicalEntities).filter(v => v && (Array.isArray(v) ? v.length > 0 : true)).length;

    if (totalExtractions > 10) {
      result.confidence = Math.min(0.95, result.confidence + 0.1);
    } else if (totalExtractions > 5) {
      result.confidence = Math.min(0.9, result.confidence + 0.05);
    }

    return result;
  }

  /**
   * Normalize array values from LLM results
   */
  private normalizeArray(value: any): string[] {
    if (!value) return [];
    if (Array.isArray(value)) return value.filter(v => v && typeof v === 'string');
    if (typeof value === 'string') return [value];
    return [];
  }

  /**
   * Remove duplicate entities based on value and type
   */
  private deduplicateEntities(entities: ExtractedEntity[]): ExtractedEntity[] {
    const seen = new Set<string>();
    const deduped: ExtractedEntity[] = [];

    for (const entity of entities) {
      const key = `${entity.type}:${entity.value.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(entity);
      }
    }

    return deduped.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Extract specific entity types from text
   */
  async extractSpecificEntities(
    text: string,
    entityTypes: string[],
    domain?: string
  ): Promise<Record<string, ExtractedEntity[]>> {
    const result: Record<string, ExtractedEntity[]> = {};
    
    for (const entityType of entityTypes) {
      result[entityType] = [];
      
      const patterns = this.entityPatterns.get(entityType);
      if (patterns) {
        for (const pattern of patterns) {
          let match;
          const regex = new RegExp(pattern.source, pattern.flags);
          
          while ((match = regex.exec(text)) !== null) {
            result[entityType].push({
              type: entityType,
              value: match[0].trim(),
              confidence: 0.8,
              start: match.index,
              end: match.index + match[0].length,
              metadata: {
                extractionMethod: 'pattern',
                pattern: pattern.source,
              },
            });
          }
        }
      }
    }

    return result;
  }

  /**
   * Validate extracted entities against business rules
   */
  validateEntities(entities: ExtractedEntity[], context?: Record<string, any>): {
    valid: ExtractedEntity[];
    invalid: ExtractedEntity[];
    warnings: string[];
  } {
    const valid: ExtractedEntity[] = [];
    const invalid: ExtractedEntity[] = [];
    const warnings: string[] = [];

    for (const entity of entities) {
      let isValid = true;
      
      // Basic validation rules
      switch (entity.type) {
        case 'email':
          isValid = this.validateEmail(entity.value);
          break;
        case 'date':
          isValid = this.validateDate(entity.value);
          break;
        case 'currency':
          isValid = this.validateCurrency(entity.value);
          break;
        case 'percentage':
          isValid = this.validatePercentage(entity.value);
          break;
        default:
          isValid = entity.value.length > 0;
      }

      if (isValid) {
        valid.push(entity);
      } else {
        invalid.push(entity);
        warnings.push(`Invalid ${entity.type}: ${entity.value}`);
      }
    }

    return { valid, invalid, warnings };
  }

  private validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private validateDate(date: string): boolean {
    const parsedDate = new Date(date);
    return !isNaN(parsedDate.getTime());
  }

  private validateCurrency(currency: string): boolean {
    const amount = parseFloat(currency.replace(/[$,]/g, ''));
    return !isNaN(amount) && amount >= 0;
  }

  private validatePercentage(percentage: string): boolean {
    const value = parseFloat(percentage.replace('%', ''));
    return !isNaN(value) && value >= 0 && value <= 100;
  }

  /**
   * Get supported entity types
   */
  getSupportedEntityTypes(): string[] {
    return Array.from(this.entityPatterns.keys());
  }

  /**
   * Add custom entity pattern
   */
  addCustomPattern(entityType: string, patterns: RegExp[]): void {
    const existing = this.entityPatterns.get(entityType) || [];
    this.entityPatterns.set(entityType, [...existing, ...patterns]);
  }
}