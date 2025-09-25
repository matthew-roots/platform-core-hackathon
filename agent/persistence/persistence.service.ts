import { PrismaClient } from './client/client';
import * as crypto from 'crypto';
// Using console.log instead of Encore logger since this is now in agent/
const log = {
  info: (message: string, data?: any) => console.log(`[INFO] ${message}`, data || ''),
  error: (message: string, data?: any) => console.error(`[ERROR] ${message}`, data || ''),
  warn: (message: string, data?: any) => console.warn(`[WARN] ${message}`, data || ''),
};
import Redis from 'ioredis';

export interface PersistenceConfig {
  redisUrl?: string;
  redisTtl?: number;
  batchSize?: number;
}

export interface FlowExecutionData {
  id: string;
  organizationId: string;
  flowId: string;
  status: string;
  input?: any;
  output?: any;
  error?: any;
  runId?: string;
}

export interface StepExecutionData {
  id: string;
  flowExecutionId: string;
  organizationId: string;
  stepId: string;
  status: string;
  activityType?: string;
  input?: any;
  output?: any;
  error?: any;
  attempt?: number;
  maxAttempts?: number;
  retryPolicy?: any;
}

export interface ItemData {
  id?: string;
  organizationId: string;
  flowExecutionId: string;
  stepExecutionId?: string;
  externalId?: string;
  type: string;
  status?: string;
  data: any;
  metadata?: any;
}

export interface DocumentData {
  id?: string;
  itemId: string;
  organizationId: string;
  flowExecutionId: string;
  stepExecutionId?: string;
  externalId?: string;
  type: string;
  name: string;
  mimeType?: string;
  size?: bigint;
  storageUri?: string;
  content?: string;
  status?: string;
  pageCount?: number;
  language?: string;
}

export interface FieldData {
  id?: string;
  documentId: string;
  itemId: string;
  organizationId: string;
  key: string;
  type: string;
  value: any;
  confidence?: number;
  boundingBox?: any;
  pageNumber?: number;
  isValid?: boolean;
  validationError?: string;
}

export interface ArtifactData {
  id?: string;
  organizationId: string;
  itemId?: string;
  documentId?: string;
  flowExecutionId?: string;
  stepExecutionId?: string;
  type: string;
  storageType: string;
  uri: string;
  size: bigint;
  checksum: string;
  metadata?: any;
  mimeType?: string;
  encoding?: string;
  expiresAt?: Date;
}

export interface CheckpointData {
  id?: string;
  organizationId: string;
  flowExecutionId: string;
  stepExecutionId?: string;
  runId: string;
  sequenceNumber?: number;
  state: any;
  artifactIds?: string[];
  metadata?: any;
  isRestorePoint?: boolean;
}

export interface BatchResult<T> {
  processed: T[];
  errors: Array<{ item: T; error: string }>;
}

export class PersistenceService {
  private prisma: PrismaClient;
  private redis?: Redis;
  private config: PersistenceConfig;

  constructor(prisma: PrismaClient, config: PersistenceConfig = {}) {
    this.prisma = prisma;
    this.config = {
      redisTtl: 3600, // 1 hour default
      batchSize: 100,
      ...config,
    };

    if (config.redisUrl) {
      this.redis = new Redis(config.redisUrl);
    }
  }

  // ============= LIFECYCLE TRACKING =============

  async recordFlowExecutionStart(data: FlowExecutionData): Promise<void> {
    try {
      // Check if record already exists
      const existing = await this.prisma.flowExecution.findFirst({
        where: { temporal_workflow_id: data.id },
      });

      if (existing) {
        // Update existing record
        await this.prisma.flowExecution.update({
          where: { 
            flowExecutionId: {
              organizationId: existing.organizationId,
              id: existing.id
            }
          },
          data: {
            status: 'running',
            input: data.input,
            startedAt: new Date(),
            updatedAt: new Date(),
            updatedBy: data.id,
          },
        });
      } else {
        // Create new record
        await this.prisma.flowExecution.create({
          data: {
            id: data.id, // The flow execution ID (UUID)
            organizationId: data.organizationId,
            flowId: data.flowId,
            status: data.status || 'running',
            temporal_workflow_id: data.id, // Store workflow ID in temporal_workflow_id field
            input: data.input,
            startedAt: new Date(),
            createdBy: crypto.randomUUID(), // Generate a system user UUID  
            createdAt: new Date(),
          },
        });
      }

      log.info('Flow execution started', { 
        flowExecutionId: data.id, 
        organizationId: data.organizationId,
        flowId: data.flowId,
        isUpdate: !!existing
      });
    } catch (error) {
      log.error('Failed to record flow execution start', { 
        flowExecutionId: data.id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  async recordFlowExecutionComplete(id: string, output?: any): Promise<void> {
    try {
      const completedAt = new Date();
      
      log.info('Recording flow execution completion', { 
        flowExecutionId: id,
        idType: typeof id,
        idValue: id
      });
      
      const result = await this.prisma.flowExecution.updateMany({
        where: { id: id },
        data: {
          status: 'completed',
          output,
          completedAt,
          updatedAt: new Date(),
          updatedBy: id,
        },
      });

      if (result.count === 0) {
        log.warn('Flow execution not found for completion', { temporal_workflow_id: id });
        return;
      }

      log.info('Flow execution completed', { 
        flowExecutionId: id,
        recordsUpdated: result.count
      });
    } catch (error) {
      log.error('Failed to record flow execution completion', { 
        flowExecutionId: id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  async recordFlowExecutionError(id: string, error: any): Promise<void> {
    try {
      const failedAt = new Date();
      
      const result = await this.prisma.flowExecution.updateMany({
        where: { id: id },
        data: {
          status: 'failed',
          error,
          completedAt: failedAt,
          updatedAt: new Date(),
          updatedBy: id,
        },
      });

      if (result.count === 0) {
        log.warn('Flow execution not found for error', { temporal_workflow_id: id });
        return;
      }

      log.error('Flow execution failed', { 
        flowExecutionId: id,
        recordsUpdated: result.count,
        error: error instanceof Error ? error.message : String(error)
      });
    } catch (dbError) {
      log.error('Failed to record flow execution error', { 
        flowExecutionId: id, 
        error: dbError instanceof Error ? dbError.message : String(dbError) 
      });
      throw dbError;
    }
  }

  async recordStepExecution(data: StepExecutionData): Promise<void> {
    try {
      const now = new Date();
      
      await this.prisma.stepExecution.upsert({
        where: {
          stepExecutionId: {
            organizationId: data.organizationId,
            id: data.id
          }
        },
        create: {
          id: data.id,
          flowExecutionId: data.flowExecutionId,
          organizationId: data.organizationId,
          step_name: data.stepId,
          step_type: data.activityType || 'unknown',
          status: data.status,
          input: data.input,
          output: data.output,
          error: data.error,
          retry_count: data.attempt ? data.attempt - 1 : 0,
          startedAt: data.status === 'running' ? now : undefined,
          completedAt: data.status === 'completed' ? now : undefined,
          createdAt: now,
        },
        update: {
          status: data.status,
          output: data.output,
          error: data.error,
          retry_count: data.attempt ? data.attempt - 1 : 0,
          completedAt: data.status === 'completed' ? now : 
                       data.status === 'failed' ? now : undefined,
        },
      });

      log.info('Step execution recorded', { 
        stepExecutionId: data.id, 
        flowExecutionId: data.flowExecutionId,
        status: data.status 
      });
    } catch (error) {
      log.error('Failed to record step execution', { 
        stepExecutionId: data.id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  // ============= ENTITY PERSISTENCE =============

  async persistItems(items: ItemData[]): Promise<BatchResult<ItemData>> {
    const processed: ItemData[] = [];
    const errors: Array<{ item: ItemData; error: string }> = [];

    try {
      await this.prisma.$transaction(async (tx) => {
        for (const item of items) {
          try {
            // First check if item exists by id
            const existingItem = await tx.item.findUnique({
              where: { 
                itemId: {
                  organizationId: item.organizationId,
                  id: item.id!
                }
              },
            });

            const result = existingItem
              ? await tx.item.update({
                  where: { 
                    itemId: {
                      organizationId: item.organizationId,
                      id: item.id!
                    }
                  },
                  data: {
                    status: (item.status?.toUpperCase() || 'QUEUED') as any,
                    // Note: 'data', 'metadata', 'type', 'externalId', and 'processedAt' fields don't exist in the Item model
                    // TODO: Add these fields to the schema or store elsewhere
                    updatedAt: new Date(),
                  },
                })
              : await tx.item.create({
                  data: {
                    id: item.id,
                    organizationId: item.organizationId,
                    // TODO: Clean up these default values - need proper projectId, and user IDs
                    flowExecutionId: item.flowExecutionId,
                    stepExecutionId: item.stepExecutionId,
                    displayId: 0, // Default display ID
                    projectId: item.organizationId, // Using organizationId as projectId for now
                    assignedTo: '00000000-0000-0000-0000-000000000000', // Default UUID
                    assignedBy: '00000000-0000-0000-0000-000000000000', // Default UUID
                    lastUpdatedBy: '00000000-0000-0000-0000-000000000000', // Default UUID
                    status: (item.status?.toUpperCase() || 'QUEUED') as any,
                    // Note: 'data', 'metadata', 'type', 'externalId', and 'processedAt' fields don't exist in the Item model
                    // TODO: Add these fields to the schema or store elsewhere
                  },
                });

            // Cache item ID in Redis if available
            if (this.redis && item.externalId) {
              const cacheKey = `item:${item.organizationId}:${item.externalId}`;
              await this.redis.setex(cacheKey, this.config.redisTtl!, result.id);
            }

            processed.push({ ...item, id: result.id });
          } catch (error) {
            errors.push({
              item,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }
      });

      log.info('Items persisted', { 
        processed: processed.length, 
        errors: errors.length 
      });
    } catch (error) {
      log.error('Failed to persist items', { 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }

    return { processed, errors };
  }

  async persistDocuments(documents: DocumentData[]): Promise<BatchResult<DocumentData>> {
    const processed: DocumentData[] = [];
    const errors: Array<{ item: DocumentData; error: string }> = [];

    try {
      await this.prisma.$transaction(async (tx) => {
        for (const document of documents) {
          try {
            const result = await tx.document.upsert({
              where: {
                document_item_external_unique: {
                  itemId: document.itemId,
                  externalId: document.externalId || '',
                },
              },
              update: {
                type: document.type,
                name: document.name,
                mimeType: document.mimeType,
                size: document.size,
                storageUri: document.storageUri,
                content: document.content,
                status: document.status || 'pending',
                pageCount: document.pageCount,
                language: document.language,
                processedAt: document.status === 'completed' ? new Date() : undefined,
                updatedAt: new Date(),
              },
              create: {
                id: document.id,
                itemId: document.itemId,
                organizationId: document.organizationId,
                flowExecutionId: document.flowExecutionId,
                stepExecutionId: document.stepExecutionId,
                externalId: document.externalId,
                type: document.type,
                name: document.name,
                mimeType: document.mimeType,
                size: document.size,
                storageUri: document.storageUri,
                content: document.content,
                status: document.status || 'pending',
                pageCount: document.pageCount,
                language: document.language,
                processedAt: document.status === 'completed' ? new Date() : undefined,
              },
            });

            processed.push({ ...document, id: result.id });
          } catch (error) {
            errors.push({
              item: document,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }
      });

      log.info('Documents persisted', { 
        processed: processed.length, 
        errors: errors.length 
      });
    } catch (error) {
      log.error('Failed to persist documents', { 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }

    return { processed, errors };
  }

  async persistFields(fields: FieldData[]): Promise<BatchResult<FieldData>> {
    const processed: FieldData[] = [];
    const errors: Array<{ item: FieldData; error: string }> = [];

    try {
      await this.prisma.$transaction(async (tx) => {
        for (const field of fields) {
          try {
            const result = await tx.field.upsert({
              where: {
                field_document_key_unique: {
                  documentId: field.documentId,
                  key: field.key,
                },
              },
              update: {
                type: field.type,
                value: field.value,
                confidence: field.confidence,
                boundingBox: field.boundingBox,
                pageNumber: field.pageNumber,
                isValid: field.isValid ?? true,
                validationError: field.validationError,
                extractedAt: new Date(),
                updatedAt: new Date(),
              },
              create: {
                id: field.id,
                documentId: field.documentId,
                itemId: field.itemId,
                organizationId: field.organizationId,
                key: field.key,
                type: field.type,
                value: field.value,
                confidence: field.confidence,
                boundingBox: field.boundingBox,
                pageNumber: field.pageNumber,
                isValid: field.isValid ?? true,
                validationError: field.validationError,
                extractedAt: new Date(),
              },
            });

            processed.push({ ...field, id: result.id });
          } catch (error) {
            errors.push({
              item: field,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }
      });

      log.info('Fields persisted', { 
        processed: processed.length, 
        errors: errors.length 
      });
    } catch (error) {
      log.error('Failed to persist fields', { 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }

    return { processed, errors };
  }

  async persistNestedEntities(data: {
    items: ItemData[];
    documents: DocumentData[];
    fields: FieldData[];
  }): Promise<{
    items: BatchResult<ItemData>;
    documents: BatchResult<DocumentData>;
    fields: BatchResult<FieldData>;
  }> {
    try {
      const results = await this.prisma.$transaction(async () => {
        const itemsResult = await this.persistItems(data.items);
        const documentsResult = await this.persistDocuments(data.documents);
        const fieldsResult = await this.persistFields(data.fields);

        return {
          items: itemsResult,
          documents: documentsResult,
          fields: fieldsResult,
        };
      });

      log.info('Nested entities persisted', {
        items: results.items.processed.length,
        documents: results.documents.processed.length,
        fields: results.fields.processed.length,
      });

      return results;
    } catch (error) {
      log.error('Failed to persist nested entities', { 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  // ============= ARTIFACT MANAGEMENT =============

  async createArtifact(data: ArtifactData): Promise<string> {
    try {
      const result = await this.prisma.artifact.create({
        data: {
          id: data.id,
          organizationId: data.organizationId,
          itemId: data.itemId,
          documentId: data.documentId,
          flowExecutionId: data.flowExecutionId,
          stepExecutionId: data.stepExecutionId,
          type: data.type,
          storageType: data.storageType,
          uri: data.uri,
          size: data.size,
          checksum: data.checksum,
          metadata: data.metadata,
          mimeType: data.mimeType,
          encoding: data.encoding,
          expiresAt: data.expiresAt,
        },
      });

      log.info('Artifact created', { 
        artifactId: result.id, 
        type: data.type,
        size: data.size.toString()
      });

      return result.id;
    } catch (error) {
      log.error('Failed to create artifact', { 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  async getArtifact(id: string): Promise<ArtifactData | null> {
    try {
      // Need to get organizationId somehow - this is a limitation of compound keys
      // For now, we'll need to pass organizationId as a parameter
      const artifact = await this.prisma.artifact.findFirst({
        where: { id },
      });

      if (artifact) {
        // Update access tracking
        await this.prisma.artifact.update({
          where: { 
            artifactId: {
              organizationId: artifact.organizationId,
              id
            }
          },
          data: {
            accessedAt: new Date(),
            accessCount: { increment: 1 },
          },
        });

        log.info('Artifact accessed', { 
          artifactId: id, 
          accessCount: artifact.accessCount + 1 
        });
      }

      // Convert null fields to undefined for interface compatibility
      if (artifact) {
        return {
          ...artifact,
          organizationId: artifact.organizationId,
          itemId: artifact.itemId ?? undefined,
          documentId: artifact.documentId ?? undefined,
          flowExecutionId: artifact.flowExecutionId ?? undefined,
          stepExecutionId: artifact.stepExecutionId ?? undefined,
          metadata: artifact.metadata ?? undefined,
          mimeType: artifact.mimeType ?? undefined,
          encoding: artifact.encoding ?? undefined,
          expiresAt: artifact.expiresAt ?? undefined,
        } as ArtifactData;
      }
      return null;
    } catch (error) {
      log.error('Failed to get artifact', { 
        artifactId: id, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  // ============= CHECKPOINT MANAGEMENT =============

  async createCheckpoint(data: CheckpointData): Promise<string> {
    try {
      // Get the next sequence number for this flow execution
      const lastCheckpoint = await this.prisma.checkpoint.findFirst({
        where: { flowExecutionId: data.flowExecutionId },
        orderBy: { sequenceNumber: 'desc' },
        select: { sequenceNumber: true },
      });

      const sequenceNumber = data.sequenceNumber ?? (lastCheckpoint?.sequenceNumber ?? 0) + 1;

      const result = await this.prisma.checkpoint.create({
        data: {
          id: data.id,
          organizationId: data.organizationId,
          flowExecutionId: data.flowExecutionId,
          stepExecutionId: data.stepExecutionId,
          runId: data.runId,
          sequenceNumber,
          state: data.state,
          artifactIds: data.artifactIds || [],
          metadata: data.metadata,
          isRestorePoint: data.isRestorePoint || false,
        },
      });

      log.info('Checkpoint created', { 
        checkpointId: result.id, 
        flowExecutionId: data.flowExecutionId,
        sequenceNumber 
      });

      return result.id;
    } catch (error) {
      log.error('Failed to create checkpoint', { 
        flowExecutionId: data.flowExecutionId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  async getLatestCheckpoint(flowExecutionId: string): Promise<CheckpointData | null> {
    try {
      const checkpoint = await this.prisma.checkpoint.findFirst({
        where: { flowExecutionId },
        orderBy: { sequenceNumber: 'desc' },
      });

      if (checkpoint) {
        log.info('Latest checkpoint retrieved', { 
          checkpointId: checkpoint.id, 
          flowExecutionId,
          sequenceNumber: checkpoint.sequenceNumber 
        });
      }

      // Convert null fields to undefined for interface compatibility
      if (checkpoint) {
        return {
          ...checkpoint,
          stepExecutionId: checkpoint.stepExecutionId ?? undefined,
          metadata: checkpoint.metadata ?? undefined,
          restoredAt: checkpoint.restoredAt ?? undefined,
        } as CheckpointData;
      }
      return null;
    } catch (error) {
      log.error('Failed to get latest checkpoint', { 
        flowExecutionId, 
        error: error instanceof Error ? error.message : String(error) 
      });
      throw error;
    }
  }

  // ============= BATCH OPERATIONS =============

  async processBatch<T, R>(
    items: T[],
    processor: (batch: T[]) => Promise<R[]>,
    batchSize: number = this.config.batchSize!
  ): Promise<R[]> {
    const results: R[] = [];
    
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      try {
        const batchResults = await processor(batch);
        results.push(...batchResults);
        
        log.info('Batch processed', { 
          batchNumber: Math.floor(i / batchSize) + 1,
          batchSize: batch.length,
          totalProcessed: results.length 
        });
      } catch (error) {
        log.error('Batch processing failed', { 
          batchNumber: Math.floor(i / batchSize) + 1,
          batchSize: batch.length,
          error: error instanceof Error ? error.message : String(error) 
        });
        throw error;
      }
    }

    return results;
  }

  // ============= CLEANUP =============

  async close(): Promise<void> {
    if (this.redis) {
      await this.redis.disconnect();
    }
    await this.prisma.$disconnect();
  }
}