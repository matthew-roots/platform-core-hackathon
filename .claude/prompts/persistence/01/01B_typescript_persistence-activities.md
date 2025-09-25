# TypeScript Persistence Activities for Database Operations

## Objective
Implement TypeScript activities that handle all database persistence operations for the Python workflows, providing type-safe database access through Prisma for entity storage, lifecycle tracking, and artifact management.

## Context
The persistence workflow delegates all database operations to TypeScript activities to leverage Prisma's type safety and connection pooling. These activities handle batch operations efficiently and maintain data consistency across related entities.

## Implementation Requirements

### 1. Create Base Persistence Service
Create `services/persistence/persistence.service.ts`:

```typescript
import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '@encore.dev/log';
import { Redis } from 'ioredis';

export class PersistenceService {
  private prisma: PrismaClient;
  private redis: Redis;
  
  constructor() {
    this.prisma = new PrismaClient({
      log: ['error', 'warn'],
    });
    
    this.redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
    });
  }

  // ============= LIFECYCLE TRACKING =============

  async recordFlowExecutionStart(data: {
    flowId: string;
    flowExecutionId: string;
    tenantId: string;
    input?: any;
    metadata?: any;
  }): Promise<void> {
    try {
      await this.prisma.flowExecution.upsert({
        where: { id: data.flowExecutionId },
        create: {
          id: data.flowExecutionId,
          flowId: data.flowId,
          tenantId: data.tenantId,
          status: 'running',
          startedAt: new Date(),
          input: data.input || {},
          metadata: data.metadata || {},
          stepCount: 0,
        },
        update: {
          status: 'running',
          startedAt: new Date(),
          input: data.input || {},
        },
      });
      
      logger.info('Flow execution started', { flowExecutionId: data.flowExecutionId });
    } catch (error) {
      logger.error('Failed to record flow execution start', { error, data });
      throw error;
    }
  }

  async recordFlowExecutionComplete(data: {
    flowExecutionId: string;
    output?: any;
    metrics?: {
      stepCount: number;
      completedSteps: number;
      failedSteps: number;
    };
  }): Promise<void> {
    try {
      const execution = await this.prisma.flowExecution.findUnique({
        where: { id: data.flowExecutionId },
        select: { startedAt: true },
      });

      const duration = execution?.startedAt
        ? Date.now() - execution.startedAt.getTime()
        : null;

      await this.prisma.flowExecution.update({
        where: { id: data.flowExecutionId },
        data: {
          status: 'completed',
          completedAt: new Date(),
          duration,
          output: data.output || {},
          stepCount: data.metrics?.stepCount || 0,
          completedSteps: data.metrics?.completedSteps || 0,
          failedSteps: data.metrics?.failedSteps || 0,
        },
      });
      
      logger.info('Flow execution completed', { flowExecutionId: data.flowExecutionId });
    } catch (error) {
      logger.error('Failed to record flow execution complete', { error, data });
      throw error;
    }
  }

  async recordFlowExecutionError(data: {
    flowExecutionId: string;
    error: any;
    retryCount?: number;
  }): Promise<void> {
    try {
      const execution = await this.prisma.flowExecution.findUnique({
        where: { id: data.flowExecutionId },
        select: { startedAt: true },
      });

      const duration = execution?.startedAt
        ? Date.now() - execution.startedAt.getTime()
        : null;

      await this.prisma.flowExecution.update({
        where: { id: data.flowExecutionId },
        data: {
          status: 'failed',
          failedAt: new Date(),
          duration,
          error: data.error,
          retryCount: data.retryCount || 0,
        },
      });
      
      logger.error('Flow execution failed', { flowExecutionId: data.flowExecutionId, error: data.error });
    } catch (error) {
      logger.error('Failed to record flow execution error', { error, data });
      throw error;
    }
  }

  async recordStepExecution(data: {
    stepExecutionId: string;
    flowExecutionId: string;
    stepName: string;
    activityType?: string;
    status: 'started' | 'completed' | 'failed';
    input?: any;
    output?: any;
    error?: any;
    attempt?: number;
  }): Promise<void> {
    try {
      const updateData: any = {
        status: data.status,
        activityType: data.activityType,
        attempt: data.attempt || 1,
      };

      if (data.status === 'started') {
        updateData.startedAt = new Date();
        updateData.input = data.input || {};
      } else if (data.status === 'completed') {
        const step = await this.prisma.stepExecution.findUnique({
          where: { id: data.stepExecutionId },
          select: { startedAt: true },
        });
        
        updateData.completedAt = new Date();
        updateData.output = data.output || {};
        if (step?.startedAt) {
          updateData.duration = Date.now() - step.startedAt.getTime();
        }
      } else if (data.status === 'failed') {
        updateData.failedAt = new Date();
        updateData.error = data.error;
      }

      await this.prisma.stepExecution.upsert({
        where: { id: data.stepExecutionId },
        create: {
          id: data.stepExecutionId,
          flowExecutionId: data.flowExecutionId,
          name: data.stepName,
          ...updateData,
        },
        update: updateData,
      });
      
      logger.info('Step execution recorded', { stepExecutionId: data.stepExecutionId, status: data.status });
    } catch (error) {
      logger.error('Failed to record step execution', { error, data });
      throw error;
    }
  }

  // ============= ENTITY PERSISTENCE =============

  async persistItems(data: {
    items: Array<{
      externalId?: string;
      type: string;
      data: any;
      metadata?: any;
    }>;
    flowExecutionId: string;
    stepExecutionId?: string;
    tenantId: string;
  }): Promise<string[]> {
    try {
      const createdItems = await this.prisma.$transaction(
        data.items.map(item =>
          this.prisma.item.create({
            data: {
              tenantId: data.tenantId,
              flowExecutionId: data.flowExecutionId,
              stepExecutionId: data.stepExecutionId,
              externalId: item.externalId,
              type: item.type,
              data: item.data,
              metadata: item.metadata || {},
              status: 'pending',
            },
          })
        )
      );

      const itemIds = createdItems.map(item => item.id);
      logger.info('Items persisted', { count: itemIds.length, flowExecutionId: data.flowExecutionId });
      
      // Cache item IDs for quick lookup
      await this.redis.sadd(
        `items:${data.flowExecutionId}`,
        ...itemIds
      );
      await this.redis.expire(`items:${data.flowExecutionId}`, 3600); // 1 hour TTL
      
      return itemIds;
    } catch (error) {
      logger.error('Failed to persist items', { error, data });
      throw error;
    }
  }

  async persistDocuments(data: {
    documents: Array<{
      itemId: string;
      externalId?: string;
      type: string;
      name: string;
      mimeType?: string;
      size?: bigint;
      storageUri?: string;
      content?: string;
      metadata?: any;
    }>;
    flowExecutionId: string;
    stepExecutionId?: string;
    tenantId: string;
  }): Promise<string[]> {
    try {
      const createdDocs = await this.prisma.$transaction(
        data.documents.map(doc =>
          this.prisma.document.create({
            data: {
              itemId: doc.itemId,
              tenantId: data.tenantId,
              flowExecutionId: data.flowExecutionId,
              stepExecutionId: data.stepExecutionId,
              externalId: doc.externalId,
              type: doc.type,
              name: doc.name,
              mimeType: doc.mimeType,
              size: doc.size,
              storageUri: doc.storageUri,
              content: doc.content,
              status: 'pending',
            },
          })
        )
      );

      const docIds = createdDocs.map(doc => doc.id);
      logger.info('Documents persisted', { count: docIds.length, flowExecutionId: data.flowExecutionId });
      
      return docIds;
    } catch (error) {
      logger.error('Failed to persist documents', { error, data });
      throw error;
    }
  }

  async persistFields(data: {
    fields: Array<{
      documentId: string;
      itemId: string;
      key: string;
      type: string;
      value: any;
      confidence?: number;
      boundingBox?: any;
      pageNumber?: number;
    }>;
    tenantId: string;
  }): Promise<string[]> {
    try {
      // Use upsert to handle duplicate keys
      const operations = data.fields.map(field =>
        this.prisma.field.upsert({
          where: {
            documentId_key: {
              documentId: field.documentId,
              key: field.key,
            },
          },
          create: {
            documentId: field.documentId,
            itemId: field.itemId,
            tenantId: data.tenantId,
            key: field.key,
            type: field.type,
            value: field.value,
            confidence: field.confidence,
            boundingBox: field.boundingBox,
            pageNumber: field.pageNumber,
            extractedAt: new Date(),
          },
          update: {
            value: field.value,
            confidence: field.confidence,
            boundingBox: field.boundingBox,
            pageNumber: field.pageNumber,
            extractedAt: new Date(),
          },
        })
      );

      const createdFields = await this.prisma.$transaction(operations);
      const fieldIds = createdFields.map(field => field.id);
      
      logger.info('Fields persisted', { count: fieldIds.length });
      return fieldIds;
    } catch (error) {
      logger.error('Failed to persist fields', { error, data });
      throw error;
    }
  }

  async persistNestedEntities(data: {
    entities: Array<{
      item: {
        externalId?: string;
        type: string;
        data: any;
        metadata?: any;
      };
      documents?: Array<{
        externalId?: string;
        type: string;
        name: string;
        mimeType?: string;
        storageUri?: string;
        fields?: Array<{
          key: string;
          type: string;
          value: any;
          confidence?: number;
        }>;
      }>;
    }>;
    flowExecutionId: string;
    stepExecutionId?: string;
    tenantId: string;
  }): Promise<{ itemIds: string[]; documentIds: string[]; fieldIds: string[] }> {
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const itemIds: string[] = [];
        const documentIds: string[] = [];
        const fieldIds: string[] = [];

        for (const entity of data.entities) {
          // Create item
          const item = await tx.item.create({
            data: {
              tenantId: data.tenantId,
              flowExecutionId: data.flowExecutionId,
              stepExecutionId: data.stepExecutionId,
              externalId: entity.item.externalId,
              type: entity.item.type,
              data: entity.item.data,
              metadata: entity.item.metadata || {},
              status: 'pending',
            },
          });
          itemIds.push(item.id);

          // Create documents for this item
          if (entity.documents) {
            for (const doc of entity.documents) {
              const document = await tx.document.create({
                data: {
                  itemId: item.id,
                  tenantId: data.tenantId,
                  flowExecutionId: data.flowExecutionId,
                  stepExecutionId: data.stepExecutionId,
                  externalId: doc.externalId,
                  type: doc.type,
                  name: doc.name,
                  mimeType: doc.mimeType,
                  storageUri: doc.storageUri,
                  status: 'pending',
                },
              });
              documentIds.push(document.id);

              // Create fields for this document
              if (doc.fields) {
                const fields = await Promise.all(
                  doc.fields.map(field =>
                    tx.field.create({
                      data: {
                        documentId: document.id,
                        itemId: item.id,
                        tenantId: data.tenantId,
                        key: field.key,
                        type: field.type,
                        value: field.value,
                        confidence: field.confidence,
                        extractedAt: new Date(),
                      },
                    })
                  )
                );
                fieldIds.push(...fields.map(f => f.id));
              }
            }
          }
        }

        return { itemIds, documentIds, fieldIds };
      });

      logger.info('Nested entities persisted', {
        items: result.itemIds.length,
        documents: result.documentIds.length,
        fields: result.fieldIds.length,
      });

      return result;
    } catch (error) {
      logger.error('Failed to persist nested entities', { error, data });
      throw error;
    }
  }

  // ============= ARTIFACT MANAGEMENT =============

  async createArtifact(data: {
    type: string;
    storageType: string;
    uri: string;
    size: bigint;
    checksum: string;
    mimeType?: string;
    metadata?: any;
    tenantId: string;
    itemId?: string;
    documentId?: string;
    flowExecutionId?: string;
    stepExecutionId?: string;
    expiresAt?: Date;
  }): Promise<string> {
    try {
      const artifact = await this.prisma.artifact.create({
        data: {
          tenantId: data.tenantId,
          type: data.type,
          storageType: data.storageType,
          uri: data.uri,
          size: data.size,
          checksum: data.checksum,
          mimeType: data.mimeType,
          metadata: data.metadata || {},
          itemId: data.itemId,
          documentId: data.documentId,
          flowExecutionId: data.flowExecutionId,
          stepExecutionId: data.stepExecutionId,
          expiresAt: data.expiresAt,
        },
      });

      logger.info('Artifact created', { artifactId: artifact.id, uri: data.uri });
      return artifact.id;
    } catch (error) {
      logger.error('Failed to create artifact', { error, data });
      throw error;
    }
  }

  async getArtifact(artifactId: string): Promise<any> {
    try {
      const artifact = await this.prisma.artifact.update({
        where: { id: artifactId },
        data: {
          accessedAt: new Date(),
          accessCount: { increment: 1 },
        },
      });

      if (!artifact) {
        throw new Error(`Artifact not found: ${artifactId}`);
      }

      return artifact;
    } catch (error) {
      logger.error('Failed to get artifact', { error, artifactId });
      throw error;
    }
  }

  // ============= CHECKPOINT MANAGEMENT =============

  async createCheckpoint(data: {
    flowExecutionId: string;
    stepExecutionId?: string;
    runId: string;
    state: any;
    artifactIds?: string[];
    metadata?: any;
    isRestorePoint?: boolean;
  }): Promise<string> {
    try {
      // Get next sequence number
      const lastCheckpoint = await this.prisma.checkpoint.findFirst({
        where: { flowExecutionId: data.flowExecutionId },
        orderBy: { sequenceNumber: 'desc' },
      });

      const sequenceNumber = (lastCheckpoint?.sequenceNumber || 0) + 1;

      const checkpoint = await this.prisma.checkpoint.create({
        data: {
          flowExecutionId: data.flowExecutionId,
          stepExecutionId: data.stepExecutionId,
          runId: data.runId,
          sequenceNumber,
          state: data.state,
          artifactIds: data.artifactIds || [],
          metadata: data.metadata || {},
          isRestorePoint: data.isRestorePoint || false,
        },
      });

      logger.info('Checkpoint created', {
        checkpointId: checkpoint.id,
        flowExecutionId: data.flowExecutionId,
        sequence: sequenceNumber,
      });

      return checkpoint.id;
    } catch (error) {
      logger.error('Failed to create checkpoint', { error, data });
      throw error;
    }
  }

  async getLatestCheckpoint(flowExecutionId: string): Promise<any> {
    try {
      const checkpoint = await this.prisma.checkpoint.findFirst({
        where: { flowExecutionId },
        orderBy: { sequenceNumber: 'desc' },
      });

      if (checkpoint) {
        await this.prisma.checkpoint.update({
          where: { id: checkpoint.id },
          data: { restoredAt: new Date() },
        });
      }

      return checkpoint;
    } catch (error) {
      logger.error('Failed to get latest checkpoint', { error, flowExecutionId });
      throw error;
    }
  }

  // ============= BATCH OPERATIONS =============

  async processBatch(operations: Array<{
    type: 'item' | 'document' | 'field' | 'lifecycle';
    action: 'create' | 'update';
    data: any;
  }>): Promise<{ processed: number; errors: any[] }> {
    const errors: any[] = [];
    let processed = 0;

    try {
      await this.prisma.$transaction(async (tx) => {
        for (const op of operations) {
          try {
            switch (op.type) {
              case 'item':
                if (op.action === 'create') {
                  await tx.item.create({ data: op.data });
                } else {
                  await tx.item.update({
                    where: { id: op.data.id },
                    data: op.data,
                  });
                }
                break;

              case 'document':
                if (op.action === 'create') {
                  await tx.document.create({ data: op.data });
                } else {
                  await tx.document.update({
                    where: { id: op.data.id },
                    data: op.data,
                  });
                }
                break;

              case 'field':
                if (op.action === 'create') {
                  await tx.field.create({ data: op.data });
                } else {
                  await tx.field.update({
                    where: { id: op.data.id },
                    data: op.data,
                  });
                }
                break;

              case 'lifecycle':
                // Handle lifecycle updates
                if (op.data.flowExecutionId) {
                  await tx.flowExecution.update({
                    where: { id: op.data.flowExecutionId },
                    data: op.data,
                  });
                } else if (op.data.stepExecutionId) {
                  await tx.stepExecution.update({
                    where: { id: op.data.stepExecutionId },
                    data: op.data,
                  });
                }
                break;
            }
            processed++;
          } catch (error) {
            errors.push({ operation: op, error });
          }
        }
      });

      logger.info('Batch processed', { processed, errors: errors.length });
      return { processed, errors };
    } catch (error) {
      logger.error('Batch processing failed', { error });
      throw error;
    }
  }

  async cleanup(): Promise<void> {
    await this.prisma.$disconnect();
    await this.redis.quit();
  }
}

// Singleton instance
export const persistenceService = new PersistenceService();
```

### 2. Create Temporal Activity Definitions
Create `services/persistence/activities.ts`:

```typescript
import { persistenceService } from './persistence.service';

// Activity definitions for Temporal
export const persistenceActivities = {
  // Lifecycle tracking
  recordFlowExecutionStart: persistenceService.recordFlowExecutionStart.bind(persistenceService),
  recordFlowExecutionComplete: persistenceService.recordFlowExecutionComplete.bind(persistenceService),
  recordFlowExecutionError: persistenceService.recordFlowExecutionError.bind(persistenceService),
  recordStepExecution: persistenceService.recordStepExecution.bind(persistenceService),

  // Entity persistence
  persistItems: persistenceService.persistItems.bind(persistenceService),
  persistDocuments: persistenceService.persistDocuments.bind(persistenceService),
  persistFields: persistenceService.persistFields.bind(persistenceService),
  persistNestedEntities: persistenceService.persistNestedEntities.bind(persistenceService),

  // Artifact management
  createArtifact: persistenceService.createArtifact.bind(persistenceService),
  getArtifact: persistenceService.getArtifact.bind(persistenceService),

  // Checkpoint management
  createCheckpoint: persistenceService.createCheckpoint.bind(persistenceService),
  getLatestCheckpoint: persistenceService.getLatestCheckpoint.bind(persistenceService),

  // Batch operations
  processBatch: persistenceService.processBatch.bind(persistenceService),
};

// Export activity types for TypeScript
export type PersistenceActivities = typeof persistenceActivities;
```

### 3. Create Worker Registration
Create `services/persistence/worker.ts`:

```typescript
import { Worker } from '@temporalio/worker';
import { persistenceActivities } from './activities';
import { Connection } from '@temporalio/client';

export async function createPersistenceWorker(): Promise<Worker> {
  const connection = await Connection.connect({
    address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
  });

  const worker = await Worker.create({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    taskQueue: 'persistence-activities',
    activities: persistenceActivities,
    workflowsPath: require.resolve('./workflows'),
  });

  return worker;
}

// Start worker if run directly
if (require.main === module) {
  createPersistenceWorker()
    .then(worker => worker.run())
    .catch(err => {
      console.error('Failed to start persistence worker', err);
      process.exit(1);
    });
}
```

## Acceptance Criteria

1. **Service Implementation**
   - [ ] PersistenceService class with all methods implemented
   - [ ] Proper error handling and logging
   - [ ] Transaction support for data consistency
   - [ ] Connection pooling configured

2. **Lifecycle Tracking**
   - [ ] Flow execution start/complete/error recording
   - [ ] Step execution tracking with timing
   - [ ] Retry count tracking
   - [ ] Duration calculations

3. **Entity Persistence**
   - [ ] Batch item persistence
   - [ ] Document persistence with storage references
   - [ ] Field persistence with upsert support
   - [ ] Nested entity persistence in transactions

4. **Artifact Management**
   - [ ] Artifact creation with metadata
   - [ ] Access tracking for artifacts
   - [ ] Expiration support

5. **Checkpoint Support**
   - [ ] Sequential checkpoint creation
   - [ ] State storage with artifact references
   - [ ] Restore point marking

## Testing Requirements

1. **Unit Tests**
   ```typescript
   describe('PersistenceService', () => {
     it('should record flow execution lifecycle', async () => {
       const flowId = 'test-flow';
       await persistenceService.recordFlowExecutionStart({
         flowId,
         flowExecutionId: 'exec-1',
         tenantId: 'tenant-1',
       });
       // Verify database state
     });

     it('should persist nested entities in transaction', async () => {
       const result = await persistenceService.persistNestedEntities({
         entities: [/* test data */],
         flowExecutionId: 'exec-1',
         tenantId: 'tenant-1',
       });
       // Verify all entities created
     });

     it('should handle batch operations', async () => {
       const result = await persistenceService.processBatch([
         /* batch operations */
       ]);
       expect(result.processed).toBeGreaterThan(0);
     });
   });
   ```

2. **Integration Tests**
   - Test with real PostgreSQL instance
   - Verify transaction rollback on errors
   - Test concurrent operations
   - Verify Redis caching

3. **Performance Tests**
   - Batch insert performance (>1000 items/second)
   - Query performance with indexes
   - Connection pool behavior under load

## Dependencies
- @prisma/client for database access
- ioredis for caching
- @temporalio/worker for activity registration
- @encore.dev/log for logging

## Notes
- Consider implementing retry logic for transient database errors
- Add metrics collection for monitoring
- Implement connection pool monitoring
- Consider read replicas for query operations
- Add data archival for old executions