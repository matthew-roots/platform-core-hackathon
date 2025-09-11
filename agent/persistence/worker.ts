import { Worker, NativeConnection } from '@temporalio/worker';
// Using console.log instead of Encore logger since this is now in agent/
const log = {
  info: (message: string, data?: any) => console.log(`[INFO] ${message}`, data || ''),
  error: (message: string, data?: any) => console.error(`[ERROR] ${message}`, data || ''),
  warn: (message: string, data?: any) => console.warn(`[WARN] ${message}`, data || ''),
};
import { persistenceActivities } from './activities';

export interface WorkerConfig {
  temporalAddress?: string;
  taskQueue?: string;
  namespace?: string;
  maxConcurrentActivityExecutions?: number;
  maxConcurrentWorkflowExecutions?: number;
  enableLogging?: boolean;
}

const DEFAULT_CONFIG: Required<WorkerConfig> = {
  temporalAddress: 'localhost:7233',
  taskQueue: 'persistence-activities',
  namespace: 'default',
  maxConcurrentActivityExecutions: 100,
  maxConcurrentWorkflowExecutions: 50,
  enableLogging: true,
};

export async function createPersistenceWorker(config: WorkerConfig = {}): Promise<Worker> {
  const finalConfig = { ...DEFAULT_CONFIG, ...config };
  
  try {
    // Create Temporal connection
    const connection = await NativeConnection.connect({
      address: finalConfig.temporalAddress,
    });

    log.info('Connected to Temporal server', { 
      address: finalConfig.temporalAddress,
      namespace: finalConfig.namespace 
    });

    // Create worker
    const worker = await Worker.create({
      connection,
      namespace: finalConfig.namespace,
      taskQueue: finalConfig.taskQueue,
      workflowsPath: undefined, // This worker only handles activities
      activities: persistenceActivities,
      maxConcurrentActivityExecutions: finalConfig.maxConcurrentActivityExecutions,
      maxConcurrentWorkflowExecutions: finalConfig.maxConcurrentWorkflowExecutions,
      enableLogging: finalConfig.enableLogging,
      identity: `persistence-worker-${process.pid}-${Date.now()}`,
      
      // Activity options
      activityDefaults: {
        startToCloseTimeout: '5m', // 5 minutes for most activities
        retry: {
          maximumAttempts: 3,
          initialInterval: '1s',
          maximumInterval: '30s',
          backoffCoefficient: 2.0,
          nonRetryableErrorTypes: [
            'SyntaxError',
            'TypeError',
            'ValidationError',
          ],
        },
      },
    });

    log.info('Persistence worker created successfully', {
      taskQueue: finalConfig.taskQueue,
      namespace: finalConfig.namespace,
      identity: worker.options.identity,
      maxConcurrentActivities: finalConfig.maxConcurrentActivityExecutions,
    });

    // Setup worker event handlers
    worker.onStateChange = (state: string) => {
      log.info('Worker state changed', { 
        state,
        identity: worker.options.identity 
      });
    };

    return worker;
  } catch (error) {
    log.error('Failed to create persistence worker', {
      error: error instanceof Error ? error.message : String(error),
      config: finalConfig,
    });
    throw error;
  }
}

export async function runPersistenceWorker(config: WorkerConfig = {}): Promise<void> {
  const worker = await createPersistenceWorker(config);
  
  // Setup graceful shutdown
  const shutdown = async (signal: string) => {
    log.info('Received shutdown signal, stopping worker...', { signal });
    
    try {
      await worker.shutdown();
      log.info('Worker shutdown completed');
      process.exit(0);
    } catch (error) {
      log.error('Error during worker shutdown', {
        error: error instanceof Error ? error.message : String(error),
      });
      process.exit(1);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGUSR2', () => shutdown('SIGUSR2')); // For nodemon

  // Handle uncaught exceptions
  process.on('uncaughtException', (error) => {
    log.error('Uncaught exception in worker process', {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  });

  process.on('unhandledRejection', (reason, promise) => {
    log.error('Unhandled promise rejection in worker process', {
      reason: reason instanceof Error ? reason.message : String(reason),
      promise: promise.toString(),
    });
    process.exit(1);
  });

  log.info('Starting persistence worker...');
  
  try {
    await worker.run();
  } catch (error) {
    log.error('Worker run failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

// Export worker management functions
export class PersistenceWorkerManager {
  private worker: Worker | null = null;
  private config: WorkerConfig;

  constructor(config: WorkerConfig = {}) {
    this.config = config;
  }

  async start(): Promise<void> {
    if (this.worker) {
      log.warn('Worker is already running');
      return;
    }

    this.worker = await createPersistenceWorker(this.config);
    
    log.info('Starting managed persistence worker...');
    
    // Run worker in background (non-blocking)
    this.worker.run().catch((error) => {
      log.error('Worker run failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  async stop(): Promise<void> {
    if (!this.worker) {
      log.warn('No worker to stop');
      return;
    }

    log.info('Stopping managed persistence worker...');
    
    try {
      await this.worker.shutdown();
      this.worker = null;
      log.info('Managed worker stopped successfully');
    } catch (error) {
      log.error('Error stopping managed worker', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  isRunning(): boolean {
    return this.worker !== null;
  }

  getWorkerInfo(): object | null {
    if (!this.worker) {
      return null;
    }

    return {
      identity: this.worker.options.identity,
      taskQueue: this.worker.options.taskQueue,
      namespace: this.worker.options.namespace,
      isRunning: this.isRunning(),
    };
  }
}

// Create singleton worker manager for easy access
export const defaultWorkerManager = new PersistenceWorkerManager();

// Main execution when this file is run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const config: WorkerConfig = {
    temporalAddress: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
    taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'persistence-activities',
    namespace: process.env.TEMPORAL_NAMESPACE || 'default',
    maxConcurrentActivityExecutions: parseInt(
      process.env.MAX_CONCURRENT_ACTIVITIES || '100'
    ),
    maxConcurrentWorkflowExecutions: parseInt(
      process.env.MAX_CONCURRENT_WORKFLOWS || '50'
    ),
    enableLogging: process.env.ENABLE_LOGGING !== 'false',
  };

  runPersistenceWorker(config).catch((error) => {
    log.error('Failed to start persistence worker', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  });
}