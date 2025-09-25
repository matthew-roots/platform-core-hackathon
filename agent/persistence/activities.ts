import { PrismaClient } from './client/client';
import * as dotenv from 'dotenv';
import * as crypto from 'crypto';

// Load environment variables from .env file
dotenv.config();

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
      prismaClient = new PrismaClient({
        datasources: {
          db: {
            url: process.env.DATABASE_URL
          }
        }
      });

      log.info('Prisma client initialized', {
        databaseUrl: process.env.DATABASE_URL?.replace(/:[^@]+@/, ':***@')
      });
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

// Activities expected by PersistenceWorkflow - map to existing flow/step execution functions
export async function persistWorkflowLifecycle(events: any[]): Promise<void> {
  log.info('Activity: persistWorkflowLifecycle', { eventCount: events.length });

  const service = getPersistenceService();

  for (const event of events) {
    try {
      // Map workflow lifecycle events to flow execution records
      if (event.event_type === 'workflow_start') {
        // Read organization_id and flow_id from event or metadata
        const organization_id = event.organization_id || event.metadata?.organization_id;
        const flow_id = event.flow_id || event.metadata?.flow_id;

        if (!organization_id) {
          throw new Error(`Missing required organization_id in workflow lifecycle event for workflow ${event.workflow_id}`);
        }
        if (!flow_id) {
          throw new Error(`Missing required flow_id in workflow lifecycle event for workflow ${event.workflow_id}`);
        }

        // Check if flow_execution_id is provided directly in event, then metadata, otherwise generate a new UUID
        let flow_execution_id = event.flow_execution_id || event.metadata?.flow_execution_id;
        if (!flow_execution_id) {
          // Generate a proper UUID for flow execution
          flow_execution_id = crypto.randomUUID();
          log.info('Generated flow_execution_id', {
            workflow_id: event.workflow_id,
            flow_execution_id: flow_execution_id
          });
        }

        const flowData: FlowExecutionData = {
          id: flow_execution_id,  // Use the UUID, not the workflow_id
          organizationId: organization_id,
          flowId: flow_id,
          status: 'running',
          input: event.data?.input_args || {},
          runId: event.data?.run_id
        };
        await service.recordFlowExecutionStart(flowData);
      } else if (event.event_type === 'workflow_complete') {
        // Try to get flow_execution_id from event directly, then metadata, then stored mapping
        let flow_execution_id = event.flow_execution_id || event.metadata?.flow_execution_id;

        if (flow_execution_id) {
          await service.recordFlowExecutionComplete(
            flow_execution_id,
            event.data?.result
          );
        } else {
          log.warn('No flow_execution_id for workflow_complete event, skipping', {
            workflow_id: event.workflow_id
          });
        }
      } else if (event.event_type === 'workflow_error') {
        // Try to get flow_execution_id from event directly, then metadata
        let flow_execution_id = event.flow_execution_id || event.metadata?.flow_execution_id;

        if (flow_execution_id) {
          await service.recordFlowExecutionError(
            flow_execution_id,
            event.data?.error
          );
        } else {
          log.warn('No flow_execution_id for workflow_error event, skipping', {
            workflow_id: event.workflow_id
          });
        }
      }
    } catch (error) {
      log.error('Failed to persist workflow lifecycle event', { event, error });
    }
  }
}

export async function persistStepLifecycle(events: any[]): Promise<void> {
  log.info('Activity: persistStepLifecycle', { eventCount: events.length });

  const service = getPersistenceService();

  for (const event of events) {
    try {
      // Map step lifecycle events to step execution records
      // Priority order for flow_execution_id:
      // 1. Direct event.flow_execution_id (from activity interceptor)
      // 2. event.metadata?.flow_execution_id 
      const flow_execution_id = event.flow_execution_id || event.metadata?.flow_execution_id;

      if (!flow_execution_id) {
        log.warn('No flow_execution_id for step lifecycle event, skipping', {
          workflow_id: event.workflow_id,
          event_type: event.event_type,
          activity_id: event.activity_id,
          step_id: event.step_id
        });
        continue;
      }

      // Use the step_execution_id from metadata (generated by the interceptor)
      // This ensures the same ID is used for start and complete events
      const step_execution_id = event.step_execution_id || event.metadata?.step_execution_id;

      if (!step_execution_id) {
        log.error('No step_execution_id provided in event', {
          event_type: event.event_type,
          workflow_id: event.workflow_id,
          activity_id: event.activity_id
        });
        // Skip if no ID - this shouldn't happen with proper interceptor setup
        continue;
      }

      // Debug logging to understand the event structure
      const organizationId = event.organization_id || event.metadata?.organization_id;
      
      log.info('DEBUG: Extracting organization_id', {
        event_organization_id: event.organization_id,
        metadata_organization_id: event.metadata?.organization_id,
        extracted_organization_id: organizationId,
        event_type: event.event_type,
        workflow_id: event.workflow_id,
        activity_id: event.activity_id
      });
      
      if (!organizationId || organizationId === 'unknown') {
        const errorMsg = `Missing or invalid organizationId in step lifecycle event for workflow ${event.workflow_id}, event_type: ${event.event_type}`;
        log.error(errorMsg, {
          event_organization_id: event.organization_id,
          metadata_organization_id: event.metadata?.organization_id,
          event_type: event.event_type,
          workflow_id: event.workflow_id,
          activity_id: event.activity_id
        });
        throw new Error(errorMsg);
      }

      const stepData: StepExecutionData = {
        id: step_execution_id,
        flowExecutionId: flow_execution_id,
        organizationId: organizationId,
        stepId: event.activity_id || event.step_id || event.event_type,
        status: event.status || (event.event_type.includes('error') ? 'failed' :
          event.event_type.includes('complete') ? 'completed' : 'active'),
        activityType: event.activity_type || event.event_type,
        input: event.data?.input_args || event.metadata?.data?.input_args || {},
        output: event.data?.result || event.metadata?.data?.result,
        error: event.data?.error || event.metadata?.data?.error
      };

      log.info('Recording step execution', {
        step_execution_id: stepData.id,
        flow_execution_id: stepData.flowExecutionId,
        organization_id: stepData.organizationId,
        step_id: stepData.stepId,
        status: stepData.status,
        activity_type: stepData.activityType
      });

      await service.recordStepExecution(stepData);
    } catch (error) {
      log.error('Failed to persist step lifecycle event', { event, error });
    }
  }
}

export async function createRelationships(relationships: any[]): Promise<any> {
  log.info('Activity: createRelationships', { count: relationships.length });

  // Relationships are already established through foreign keys when entities are created
  // This activity processes the relationship metadata to ensure proper linking
  const processed = [];
  const errors = [];

  for (const rel of relationships) {
    try {
      // Log the relationship for tracking
      log.info('Processing relationship', {
        parent_id: rel.parent_id,
        parent_type: rel.parent_type,
        child_id: rel.child_id,
        child_type: rel.child_type
      });

      // The actual foreign key relationships are set when persisting the entities
      // For example:
      // - Fields have documentId when linked to documents
      // - Documents have itemId when linked to items
      // - StepExecutions have flowExecutionId
      processed.push(rel);
    } catch (error) {
      errors.push({ item: rel, error: String(error) });
    }
  }

  return { processed, errors };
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
  persistWorkflowLifecycle,
  persistStepLifecycle,
  createRelationships,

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