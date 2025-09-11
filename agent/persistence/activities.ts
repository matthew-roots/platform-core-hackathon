import { PrismaClient } from '@prisma/client';
// Using console.log instead of Encore logger since this is now in agent/
const log = {
  info: (message: string, data?: any) => console.log(`[INFO] ${message}`, data || ''),
  error: (message: string, data?: any) => console.error(`[ERROR] ${message}`, data || ''),
  warn: (message: string, data?: any) => console.warn(`[WARN] ${message}`, data || ''),
};
import {
  PersistenceService,
  PersistenceConfig,
  FlowExecutionData,
  StepExecutionData,
  ItemData,
  DocumentData,
  FieldData,
  ArtifactData,
  CheckpointData,
  BatchResult,
} from './persistence.service';

// Initialize shared instances
let prismaClient: PrismaClient;
let persistenceService: PersistenceService;

function getPersistenceService(): PersistenceService {
  if (!persistenceService) {
    if (!prismaClient) {
      prismaClient = new PrismaClient();
    }
    
    const config: PersistenceConfig = {
      redisUrl: process.env.REDIS_URL,
      redisTtl: parseInt(process.env.REDIS_TTL || '3600'),
      batchSize: parseInt(process.env.BATCH_SIZE || '100'),
    };
    
    persistenceService = new PersistenceService(prismaClient, config);
  }
  
  return persistenceService;
}

// ============= LIFECYCLE TRACKING ACTIVITIES =============

export async function recordFlowExecutionStart(data: FlowExecutionData): Promise<void> {
  const service = getPersistenceService();
  await service.recordFlowExecutionStart(data);
  log.info('Activity: recordFlowExecutionStart completed', { flowExecutionId: data.id });
}

export async function recordFlowExecutionComplete(id: string, output?: any): Promise<void> {
  const service = getPersistenceService();
  await service.recordFlowExecutionComplete(id, output);
  log.info('Activity: recordFlowExecutionComplete completed', { flowExecutionId: id });
}

export async function recordFlowExecutionError(id: string, error: any): Promise<void> {
  const service = getPersistenceService();
  await service.recordFlowExecutionError(id, error);
  log.info('Activity: recordFlowExecutionError completed', { flowExecutionId: id });
}

export async function recordStepExecution(data: StepExecutionData): Promise<void> {
  const service = getPersistenceService();
  await service.recordStepExecution(data);
  log.info('Activity: recordStepExecution completed', { 
    stepExecutionId: data.id,
    status: data.status 
  });
}

// ============= ENTITY PERSISTENCE ACTIVITIES =============

export async function persistItems(items: ItemData[]): Promise<BatchResult<ItemData>> {
  const service = getPersistenceService();
  const result = await service.persistItems(items);
  log.info('Activity: persistItems completed', { 
    processed: result.processed.length,
    errors: result.errors.length 
  });
  return result;
}

export async function persistDocuments(documents: DocumentData[]): Promise<BatchResult<DocumentData>> {
  const service = getPersistenceService();
  const result = await service.persistDocuments(documents);
  log.info('Activity: persistDocuments completed', { 
    processed: result.processed.length,
    errors: result.errors.length 
  });
  return result;
}

export async function persistFields(fields: FieldData[]): Promise<BatchResult<FieldData>> {
  const service = getPersistenceService();
  const result = await service.persistFields(fields);
  log.info('Activity: persistFields completed', { 
    processed: result.processed.length,
    errors: result.errors.length 
  });
  return result;
}

export async function persistNestedEntities(data: {
  items: ItemData[];
  documents: DocumentData[];
  fields: FieldData[];
}): Promise<{
  items: BatchResult<ItemData>;
  documents: BatchResult<DocumentData>;
  fields: BatchResult<FieldData>;
}> {
  const service = getPersistenceService();
  const result = await service.persistNestedEntities(data);
  log.info('Activity: persistNestedEntities completed', {
    itemsProcessed: result.items.processed.length,
    documentsProcessed: result.documents.processed.length,
    fieldsProcessed: result.fields.processed.length,
  });
  return result;
}

// ============= ARTIFACT MANAGEMENT ACTIVITIES =============

export async function createArtifact(data: ArtifactData): Promise<string> {
  const service = getPersistenceService();
  const result = await service.createArtifact(data);
  log.info('Activity: createArtifact completed', { 
    artifactId: result,
    type: data.type 
  });
  return result;
}

export async function getArtifact(id: string): Promise<ArtifactData | null> {
  const service = getPersistenceService();
  const result = await service.getArtifact(id);
  log.info('Activity: getArtifact completed', { 
    artifactId: id,
    found: !!result 
  });
  return result;
}

// ============= CHECKPOINT MANAGEMENT ACTIVITIES =============

export async function createCheckpoint(data: CheckpointData): Promise<string> {
  const service = getPersistenceService();
  const result = await service.createCheckpoint(data);
  log.info('Activity: createCheckpoint completed', { 
    checkpointId: result,
    flowExecutionId: data.flowExecutionId 
  });
  return result;
}

export async function getLatestCheckpoint(flowExecutionId: string): Promise<CheckpointData | null> {
  const service = getPersistenceService();
  const result = await service.getLatestCheckpoint(flowExecutionId);
  log.info('Activity: getLatestCheckpoint completed', { 
    flowExecutionId,
    found: !!result,
    sequenceNumber: result?.sequenceNumber 
  });
  return result;
}

// ============= BATCH PROCESSING ACTIVITIES =============

export async function processBatch<T, R>(
  items: T[],
  processorName: string,
  batchSize?: number
): Promise<R[]> {
  const service = getPersistenceService();
  
  // Map processor name to actual function
  const processors: Record<string, (batch: any[]) => Promise<any[]>> = {
    persistItems: async (batch: ItemData[]) => {
      const result = await service.persistItems(batch);
      return result.processed;
    },
    persistDocuments: async (batch: DocumentData[]) => {
      const result = await service.persistDocuments(batch);
      return result.processed;
    },
    persistFields: async (batch: FieldData[]) => {
      const result = await service.persistFields(batch);
      return result.processed;
    },
  };
  
  const processor = processors[processorName];
  if (!processor) {
    throw new Error(`Unknown processor: ${processorName}`);
  }
  
  const result = await service.processBatch(items, processor, batchSize);
  log.info('Activity: processBatch completed', { 
    processorName,
    totalProcessed: result.length 
  });
  return result;
}

// ============= UTILITY ACTIVITIES =============

export async function healthCheck(): Promise<{ status: string; timestamp: string }> {
  try {
    const service = getPersistenceService();
    // Simple database connectivity check
    await prismaClient.$queryRaw`SELECT 1`;
    
    log.info('Activity: healthCheck completed - healthy');
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    log.error('Activity: healthCheck failed', { 
      error: error instanceof Error ? error.message : String(error) 
    });
    return {
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function cleanup(): Promise<void> {
  if (persistenceService) {
    await persistenceService.close();
    log.info('Activity: cleanup completed');
  }
}

// ============= ACTIVITY REGISTRY =============

export const persistenceActivities = {
  // Lifecycle tracking
  recordFlowExecutionStart,
  recordFlowExecutionComplete,
  recordFlowExecutionError,
  recordStepExecution,
  
  // Entity persistence
  persistItems,
  persistDocuments,
  persistFields,
  persistNestedEntities,
  
  // Artifact management
  createArtifact,
  getArtifact,
  
  // Checkpoint management
  createCheckpoint,
  getLatestCheckpoint,
  
  // Batch processing
  processBatch,
  
  // Utilities
  healthCheck,
  cleanup,
};

// Export activity types for Temporal worker configuration
export type PersistenceActivities = typeof persistenceActivities;

// Activity interface for type-safe imports
export interface IPersistenceActivities {
  recordFlowExecutionStart(data: FlowExecutionData): Promise<void>;
  recordFlowExecutionComplete(id: string, output?: any): Promise<void>;
  recordFlowExecutionError(id: string, error: any): Promise<void>;
  recordStepExecution(data: StepExecutionData): Promise<void>;
  
  persistItems(items: ItemData[]): Promise<BatchResult<ItemData>>;
  persistDocuments(documents: DocumentData[]): Promise<BatchResult<DocumentData>>;
  persistFields(fields: FieldData[]): Promise<BatchResult<FieldData>>;
  persistNestedEntities(data: {
    items: ItemData[];
    documents: DocumentData[];
    fields: FieldData[];
  }): Promise<{
    items: BatchResult<ItemData>;
    documents: BatchResult<DocumentData>;
    fields: BatchResult<FieldData>;
  }>;
  
  createArtifact(data: ArtifactData): Promise<string>;
  getArtifact(id: string): Promise<ArtifactData | null>;
  
  createCheckpoint(data: CheckpointData): Promise<string>;
  getLatestCheckpoint(flowExecutionId: string): Promise<CheckpointData | null>;
  
  processBatch<T, R>(items: T[], processorName: string, batchSize?: number): Promise<R[]>;
  
  healthCheck(): Promise<{ status: string; timestamp: string }>;
  cleanup(): Promise<void>;
}