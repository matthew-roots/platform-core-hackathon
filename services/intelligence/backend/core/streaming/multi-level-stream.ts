/**
 * Multi-level Streaming Manager
 * 
 * Handles token, chunk, and state level streaming with backpressure management,
 * priority queuing, and multiplexed streaming support
 */

import { EventEmitter } from "events";
import log from "encore.dev/log";
import { EnhancedState } from "../state/enhanced-state";

/**
 * Stream levels with different granularities
 */
export enum StreamLevel {
  TOKEN = "token",     // Individual tokens from LLM
  CHUNK = "chunk",     // Logical chunks (e.g., workflow sections)
  STATE = "state",     // State updates
  COMPLETE = "complete" // Full completion
}

/**
 * Stream event types
 */
export enum StreamEventType {
  DATA = "data",
  ERROR = "error",
  END = "end",
  BACKPRESSURE = "backpressure",
  RESUME = "resume",
}

/**
 * Stream packet structure
 */
export interface StreamPacket {
  id: string;
  sessionId: string;
  level: StreamLevel;
  type: StreamEventType;
  data?: any;
  metadata: {
    timestamp: string;
    sequence: number;
    priority: number;
    agent?: string;
    progress?: number;
  };
}

/**
 * Stream consumer interface
 */
export interface StreamConsumer {
  id: string;
  sessionId: string;
  levels: Set<StreamLevel>;
  priority: number;
  onData: (packet: StreamPacket) => Promise<void>;
  onError?: (error: Error) => void;
  onEnd?: () => void;
}

/**
 * Priority queue implementation
 */
class PriorityQueue<T> {
  private items: Array<{ item: T; priority: number }> = [];
  
  enqueue(item: T, priority: number): void {
    const element = { item, priority };
    let added = false;
    
    for (let i = 0; i < this.items.length; i++) {
      if (element.priority > this.items[i].priority) {
        this.items.splice(i, 0, element);
        added = true;
        break;
      }
    }
    
    if (!added) {
      this.items.push(element);
    }
  }
  
  dequeue(): T | undefined {
    return this.items.shift()?.item;
  }
  
  peek(): T | undefined {
    return this.items[0]?.item;
  }
  
  size(): number {
    return this.items.length;
  }
  
  clear(): void {
    this.items = [];
  }
}

/**
 * Backpressure controller
 */
class BackpressureController {
  private highWaterMark: number;
  private lowWaterMark: number;
  private currentSize: number = 0;
  private isPaused: boolean = false;
  
  constructor(highWaterMark: number = 1000, lowWaterMark: number = 500) {
    this.highWaterMark = highWaterMark;
    this.lowWaterMark = lowWaterMark;
  }
  
  add(size: number): boolean {
    this.currentSize += size;
    
    if (this.currentSize >= this.highWaterMark && !this.isPaused) {
      this.isPaused = true;
      return true; // Signal backpressure
    }
    
    return false;
  }
  
  remove(size: number): boolean {
    this.currentSize -= size;
    
    if (this.currentSize <= this.lowWaterMark && this.isPaused) {
      this.isPaused = false;
      return true; // Signal resume
    }
    
    return false;
  }
  
  isPressured(): boolean {
    return this.isPaused;
  }
  
  getUtilization(): number {
    return this.currentSize / this.highWaterMark;
  }
  
  reset(): void {
    this.currentSize = 0;
    this.isPaused = false;
  }
}

/**
 * Multi-level Streaming Manager
 */
export class MultiLevelStreamManager extends EventEmitter {
  private consumers: Map<string, StreamConsumer> = new Map();
  private queues: Map<StreamLevel, PriorityQueue<StreamPacket>> = new Map();
  private backpressureControllers: Map<string, BackpressureController> = new Map();
  private sequenceCounters: Map<string, number> = new Map();
  private streamMetrics: Map<string, {
    packetsIn: number;
    packetsOut: number;
    bytesIn: number;
    bytesOut: number;
    errors: number;
    backpressureEvents: number;
  }> = new Map();
  private processingInterval: NodeJS.Timeout | null = null;
  private isProcessing: boolean = false;
  
  constructor() {
    super();
    this.initializeQueues();
    this.startProcessing();
  }
  
  /**
   * Initialize priority queues for each stream level
   */
  private initializeQueues(): void {
    Object.values(StreamLevel).forEach(level => {
      this.queues.set(level as StreamLevel, new PriorityQueue<StreamPacket>());
    });
  }
  
  /**
   * Start the processing loop
   */
  private startProcessing(): void {
    if (this.processingInterval) {
      return;
    }
    
    this.processingInterval = setInterval(() => {
      this.processQueues();
    }, 10); // Process every 10ms for low latency
  }
  
  /**
   * Stop the processing loop
   */
  stopProcessing(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }
  }
  
  /**
   * Register a stream consumer
   */
  registerConsumer(consumer: StreamConsumer): void {
    this.consumers.set(consumer.id, consumer);
    this.backpressureControllers.set(consumer.id, new BackpressureController());
    
    if (!this.streamMetrics.has(consumer.sessionId)) {
      this.streamMetrics.set(consumer.sessionId, {
        packetsIn: 0,
        packetsOut: 0,
        bytesIn: 0,
        bytesOut: 0,
        errors: 0,
        backpressureEvents: 0,
      });
    }
    
    log.info("Stream consumer registered", {
      consumerId: consumer.id,
      sessionId: consumer.sessionId,
      levels: Array.from(consumer.levels),
      priority: consumer.priority,
    });
  }
  
  /**
   * Unregister a stream consumer
   */
  unregisterConsumer(consumerId: string): void {
    const consumer = this.consumers.get(consumerId);
    if (consumer) {
      this.consumers.delete(consumerId);
      this.backpressureControllers.delete(consumerId);
      
      log.info("Stream consumer unregistered", {
        consumerId: consumer.id,
        sessionId: consumer.sessionId,
      });
    }
  }
  
  /**
   * Stream a packet to consumers
   */
  async stream(packet: StreamPacket): Promise<void> {
    // Update metrics
    const metrics = this.streamMetrics.get(packet.sessionId);
    if (metrics) {
      metrics.packetsIn++;
      metrics.bytesIn += JSON.stringify(packet).length;
    }
    
    // Get or create sequence number
    const sequenceKey = `${packet.sessionId}-${packet.level}`;
    const sequence = (this.sequenceCounters.get(sequenceKey) || 0) + 1;
    this.sequenceCounters.set(sequenceKey, sequence);
    
    // Add sequence to packet
    packet.metadata.sequence = sequence;
    
    // Add to appropriate queue
    const queue = this.queues.get(packet.level);
    if (queue) {
      queue.enqueue(packet, packet.metadata.priority);
      
      log.debug("Packet queued for streaming", {
        packetId: packet.id,
        sessionId: packet.sessionId,
        level: packet.level,
        sequence: sequence,
        queueSize: queue.size(),
      });
    }
  }
  
  /**
   * Process queues and deliver packets to consumers
   */
  private async processQueues(): Promise<void> {
    if (this.isProcessing) {
      return; // Prevent concurrent processing
    }
    
    this.isProcessing = true;
    
    try {
      // Process each level in priority order
      const levels = [StreamLevel.TOKEN, StreamLevel.CHUNK, StreamLevel.STATE, StreamLevel.COMPLETE];
      
      for (const level of levels) {
        const queue = this.queues.get(level);
        if (!queue || queue.size() === 0) {
          continue;
        }
        
        // Process up to 10 packets per level per cycle
        for (let i = 0; i < 10 && queue.size() > 0; i++) {
          const packet = queue.dequeue();
          if (!packet) break;
          
          await this.deliverPacket(packet);
        }
      }
    } catch (error) {
      log.error("Error processing stream queues", { error });
    } finally {
      this.isProcessing = false;
    }
  }
  
  /**
   * Deliver a packet to relevant consumers
   */
  private async deliverPacket(packet: StreamPacket): Promise<void> {
    const consumers = Array.from(this.consumers.values())
      .filter(c => c.sessionId === packet.sessionId && c.levels.has(packet.level))
      .sort((a, b) => b.priority - a.priority); // Higher priority first
    
    for (const consumer of consumers) {
      const controller = this.backpressureControllers.get(consumer.id);
      
      // Check backpressure
      if (controller?.isPressured()) {
        log.debug("Consumer backpressured, requeuing packet", {
          consumerId: consumer.id,
          packetId: packet.id,
        });
        
        // Requeue the packet with lower priority
        const queue = this.queues.get(packet.level);
        if (queue) {
          queue.enqueue(packet, packet.metadata.priority - 1);
        }
        
        const metrics = this.streamMetrics.get(packet.sessionId);
        if (metrics) {
          metrics.backpressureEvents++;
        }
        
        continue;
      }
      
      try {
        // Add to backpressure controller
        const packetSize = JSON.stringify(packet).length;
        const shouldPause = controller?.add(packetSize) || false;
        
        if (shouldPause) {
          this.emit(StreamEventType.BACKPRESSURE, {
            consumerId: consumer.id,
            sessionId: packet.sessionId,
          });
        }
        
        // Deliver packet
        await consumer.onData(packet);
        
        // Update metrics
        const metrics = this.streamMetrics.get(packet.sessionId);
        if (metrics) {
          metrics.packetsOut++;
          metrics.bytesOut += packetSize;
        }
        
        // Remove from backpressure controller
        const shouldResume = controller?.remove(packetSize) || false;
        
        if (shouldResume) {
          this.emit(StreamEventType.RESUME, {
            consumerId: consumer.id,
            sessionId: packet.sessionId,
          });
        }
      } catch (error) {
        log.error("Error delivering packet to consumer", {
          consumerId: consumer.id,
          packetId: packet.id,
          error,
        });
        
        const metrics = this.streamMetrics.get(packet.sessionId);
        if (metrics) {
          metrics.errors++;
        }
        
        if (consumer.onError) {
          consumer.onError(error instanceof Error ? error : new Error(String(error)));
        }
      }
    }
  }
  
  /**
   * Stream tokens from LLM output
   */
  async streamTokens(
    sessionId: string,
    tokens: AsyncIterable<string>,
    agent?: string
  ): Promise<void> {
    let tokenCount = 0;
    
    for await (const token of tokens) {
      const packet: StreamPacket = {
        id: `token-${Date.now()}-${tokenCount}`,
        sessionId,
        level: StreamLevel.TOKEN,
        type: StreamEventType.DATA,
        data: { token },
        metadata: {
          timestamp: new Date().toISOString(),
          sequence: 0, // Will be set by stream()
          priority: 10, // High priority for tokens
          agent,
        },
      };
      
      await this.stream(packet);
      tokenCount++;
    }
    
    log.debug("Token streaming completed", {
      sessionId,
      tokenCount,
      agent,
    });
  }
  
  /**
   * Stream workflow chunks
   */
  async streamChunks(
    sessionId: string,
    chunks: Array<{ id: string; type: string; content: any; progress: number }>,
    agent?: string
  ): Promise<void> {
    for (const chunk of chunks) {
      const packet: StreamPacket = {
        id: chunk.id,
        sessionId,
        level: StreamLevel.CHUNK,
        type: StreamEventType.DATA,
        data: chunk,
        metadata: {
          timestamp: new Date().toISOString(),
          sequence: 0, // Will be set by stream()
          priority: 5, // Medium priority for chunks
          agent,
          progress: chunk.progress,
        },
      };
      
      await this.stream(packet);
      
      // Add delay for progressive streaming effect
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  
  /**
   * Stream state updates
   */
  async streamStateUpdate(
    sessionId: string,
    stateUpdate: Partial<EnhancedState>,
    agent?: string
  ): Promise<void> {
    const packet: StreamPacket = {
      id: `state-${Date.now()}`,
      sessionId,
      level: StreamLevel.STATE,
      type: StreamEventType.DATA,
      data: stateUpdate,
      metadata: {
        timestamp: new Date().toISOString(),
        sequence: 0, // Will be set by stream()
        priority: 3, // Lower priority for state updates
        agent,
      },
    };
    
    await this.stream(packet);
  }
  
  /**
   * Signal stream completion
   */
  async streamComplete(sessionId: string): Promise<void> {
    const packet: StreamPacket = {
      id: `complete-${Date.now()}`,
      sessionId,
      level: StreamLevel.COMPLETE,
      type: StreamEventType.END,
      metadata: {
        timestamp: new Date().toISOString(),
        sequence: 0, // Will be set by stream()
        priority: 1, // Lowest priority
      },
    };
    
    await this.stream(packet);
    
    // Notify consumers
    const consumers = Array.from(this.consumers.values())
      .filter(c => c.sessionId === sessionId);
    
    for (const consumer of consumers) {
      if (consumer.onEnd) {
        consumer.onEnd();
      }
    }
  }
  
  /**
   * Get stream metrics for a session
   */
  getMetrics(sessionId: string): any {
    const metrics = this.streamMetrics.get(sessionId);
    
    if (!metrics) {
      return null;
    }
    
    // Calculate additional metrics
    const queueSizes: Record<string, number> = {};
    this.queues.forEach((queue, level) => {
      queueSizes[level] = queue.size();
    });
    
    const backpressureStatus: Record<string, any> = {};
    this.consumers.forEach(consumer => {
      if (consumer.sessionId === sessionId) {
        const controller = this.backpressureControllers.get(consumer.id);
        if (controller) {
          backpressureStatus[consumer.id] = {
            isPressured: controller.isPressured(),
            utilization: controller.getUtilization(),
          };
        }
      }
    });
    
    return {
      ...metrics,
      queueSizes,
      backpressureStatus,
      throughput: {
        packetsPerSecond: metrics.packetsOut / (Date.now() / 1000), // Rough estimate
        bytesPerSecond: metrics.bytesOut / (Date.now() / 1000),
      },
      errorRate: metrics.errors / Math.max(1, metrics.packetsIn),
    };
  }
  
  /**
   * Clear all queues for a session
   */
  clearSession(sessionId: string): void {
    // Remove consumers for this session
    const consumerIds = Array.from(this.consumers.entries())
      .filter(([_, consumer]) => consumer.sessionId === sessionId)
      .map(([id, _]) => id);
    
    consumerIds.forEach(id => this.unregisterConsumer(id));
    
    // Clear metrics
    this.streamMetrics.delete(sessionId);
    
    // Clear sequence counters
    const sequenceKeys = Array.from(this.sequenceCounters.keys())
      .filter(key => key.startsWith(sessionId));
    
    sequenceKeys.forEach(key => this.sequenceCounters.delete(key));
    
    log.info("Session cleared from streaming manager", { sessionId });
  }
  
  /**
   * Create a multiplexed stream for multiple sessions
   */
  createMultiplexedStream(
    sessionIds: string[],
    levels: Set<StreamLevel>
  ): StreamConsumer {
    const consumerId = `multiplex-${Date.now()}`;
    
    const multiplexedConsumer: StreamConsumer = {
      id: consumerId,
      sessionId: sessionIds[0], // Primary session
      levels,
      priority: 5,
      onData: async (packet) => {
        // Forward to all sessions
        for (const sessionId of sessionIds) {
          if (sessionId !== packet.sessionId) {
            const forwardedPacket = { ...packet, sessionId };
            await this.stream(forwardedPacket);
          }
        }
      },
    };
    
    this.registerConsumer(multiplexedConsumer);
    
    return multiplexedConsumer;
  }
  
  /**
   * Enable adaptive streaming based on client capabilities
   */
  enableAdaptiveStreaming(
    sessionId: string,
    bandwidthKbps: number,
    latencyMs: number
  ): void {
    // Adjust priorities based on network conditions
    const consumers = Array.from(this.consumers.values())
      .filter(c => c.sessionId === sessionId);
    
    consumers.forEach(consumer => {
      // Low bandwidth: prioritize state updates over tokens
      if (bandwidthKbps < 100) {
        if (consumer.levels.has(StreamLevel.TOKEN)) {
          consumer.priority = Math.max(1, consumer.priority - 5);
        }
        if (consumer.levels.has(StreamLevel.STATE)) {
          consumer.priority = Math.min(10, consumer.priority + 3);
        }
      }
      
      // High latency: batch more aggressively
      if (latencyMs > 500) {
        const controller = this.backpressureControllers.get(consumer.id);
        if (controller) {
          // Increase buffer sizes for high latency
          this.backpressureControllers.set(
            consumer.id,
            new BackpressureController(2000, 1000)
          );
        }
      }
    });
    
    log.info("Adaptive streaming configured", {
      sessionId,
      bandwidthKbps,
      latencyMs,
      adjustedConsumers: consumers.length,
    });
  }
}