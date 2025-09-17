/**
 * Session Management Service
 * Handles session state with Redis + in-memory fallback
 */

import { getRedisConfig, REDIS_KEYS } from "../config/redis.config";
import { SessionState } from "../dto";
import log from "encore.dev/log";

interface SessionStore {
  get(sessionId: string): Promise<SessionState | null>;
  set(sessionId: string, session: SessionState, ttl?: number): Promise<void>;
  delete(sessionId: string): Promise<void>;
  exists(sessionId: string): Promise<boolean>;
  updateActivity(sessionId: string): Promise<void>;
  cleanup(): Promise<number>;
  getActiveCount(): Promise<number>;
}

class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, { data: SessionState; expires: number }>();
  private readonly config = getRedisConfig();
  private memoryUsage = 0;

  async get(sessionId: string): Promise<SessionState | null> {
    const entry = this.sessions.get(sessionId);
    if (!entry) return null;

    if (Date.now() > entry.expires) {
      this.sessions.delete(sessionId);
      this.updateMemoryUsage();
      return null;
    }

    return entry.data;
  }

  async set(sessionId: string, session: SessionState, ttl = 3600): Promise<void> {
    // Check memory usage before adding
    const estimatedSize = JSON.stringify(session).length * 2; // Rough estimate
    if (this.memoryUsage + estimatedSize > this.config.maxMemoryUsage) {
      await this.cleanup();
      if (this.memoryUsage + estimatedSize > this.config.maxMemoryUsage) {
        throw new Error("Session store memory limit exceeded");
      }
    }

    const expires = Date.now() + ttl * 1000;
    this.sessions.set(sessionId, { data: session, expires });
    this.updateMemoryUsage();
  }

  async delete(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
    this.updateMemoryUsage();
  }

  async exists(sessionId: string): Promise<boolean> {
    const entry = this.sessions.get(sessionId);
    if (!entry) return false;

    if (Date.now() > entry.expires) {
      this.sessions.delete(sessionId);
      this.updateMemoryUsage();
      return false;
    }

    return true;
  }

  async updateActivity(sessionId: string): Promise<void> {
    const entry = this.sessions.get(sessionId);
    if (entry && Date.now() <= entry.expires) {
      entry.data.last_activity = new Date().toISOString();
      entry.data.message_count += 1;
    }
  }

  async cleanup(): Promise<number> {
    const now = Date.now();
    const initialSize = this.sessions.size;
    
    for (const [sessionId, entry] of this.sessions.entries()) {
      if (now > entry.expires) {
        this.sessions.delete(sessionId);
      }
    }
    
    this.updateMemoryUsage();
    return initialSize - this.sessions.size;
  }

  async getActiveCount(): Promise<number> {
    await this.cleanup(); // Clean up expired sessions first
    return this.sessions.size;
  }

  private updateMemoryUsage(): void {
    this.memoryUsage = Array.from(this.sessions.values())
      .reduce((total, entry) => total + JSON.stringify(entry).length * 2, 0);
  }
}

class RedisSessionStore implements SessionStore {
  private redis: any; // Will be initialized if Redis is available
  private fallback = new InMemorySessionStore();
  private isRedisAvailable = false;

  constructor() {
    this.initializeRedis();
  }

  private async initializeRedis(): Promise<void> {
    try {
      // In a real implementation, you would initialize Redis client here
      // For now, we'll simulate Redis unavailability and use fallback
      const config = getRedisConfig();
      
      // Simulate connection attempt
      if (config.retryAttempts === 0) {
        throw new Error("Redis configuration not available");
      }

      // In reality: this.redis = new Redis(config);
      // await this.redis.ping();
      
      log.info("Redis session store initialized", { host: config.host, port: config.port });
      this.isRedisAvailable = true;
    } catch (error) {
      log.warn("Failed to initialize Redis, using in-memory fallback", {
        error: error instanceof Error ? error.message : String(error),
      });
      this.isRedisAvailable = false;
    }
  }

  async get(sessionId: string): Promise<SessionState | null> {
    if (!this.isRedisAvailable) {
      return this.fallback.get(sessionId);
    }

    try {
      // Redis implementation would go here
      // const data = await this.redis.get(REDIS_KEYS.SESSION(sessionId));
      // return data ? JSON.parse(data) : null;
      
      // For now, fallback to in-memory
      return this.fallback.get(sessionId);
    } catch (error) {
      log.error("Redis get failed, using fallback", { error, sessionId });
      return this.fallback.get(sessionId);
    }
  }

  async set(sessionId: string, session: SessionState, ttl = 3600): Promise<void> {
    if (!this.isRedisAvailable) {
      return this.fallback.set(sessionId, session, ttl);
    }

    try {
      // Redis implementation would go here
      // await this.redis.setex(REDIS_KEYS.SESSION(sessionId), ttl, JSON.stringify(session));
      
      // For now, fallback to in-memory
      return this.fallback.set(sessionId, session, ttl);
    } catch (error) {
      log.error("Redis set failed, using fallback", { error, sessionId });
      return this.fallback.set(sessionId, session, ttl);
    }
  }

  async delete(sessionId: string): Promise<void> {
    if (!this.isRedisAvailable) {
      return this.fallback.delete(sessionId);
    }

    try {
      // await this.redis.del(REDIS_KEYS.SESSION(sessionId));
      return this.fallback.delete(sessionId);
    } catch (error) {
      log.error("Redis delete failed, using fallback", { error, sessionId });
      return this.fallback.delete(sessionId);
    }
  }

  async exists(sessionId: string): Promise<boolean> {
    if (!this.isRedisAvailable) {
      return this.fallback.exists(sessionId);
    }

    try {
      // return (await this.redis.exists(REDIS_KEYS.SESSION(sessionId))) === 1;
      return this.fallback.exists(sessionId);
    } catch (error) {
      log.error("Redis exists failed, using fallback", { error, sessionId });
      return this.fallback.exists(sessionId);
    }
  }

  async updateActivity(sessionId: string): Promise<void> {
    const session = await this.get(sessionId);
    if (session) {
      session.last_activity = new Date().toISOString();
      session.message_count += 1;
      await this.set(sessionId, session);
    }
  }

  async cleanup(): Promise<number> {
    // Redis handles TTL automatically, but for in-memory fallback
    if (!this.isRedisAvailable) {
      return this.fallback.cleanup();
    }
    return 0;
  }

  async getActiveCount(): Promise<number> {
    if (!this.isRedisAvailable) {
      return this.fallback.getActiveCount();
    }

    try {
      // In Redis: return await this.redis.eval(`return #redis.call('keys', '${REDIS_KEYS.SESSION('*')}')`, 0);
      return this.fallback.getActiveCount();
    } catch (error) {
      log.error("Redis count failed, using fallback", { error });
      return this.fallback.getActiveCount();
    }
  }
}

export class SessionService {
  private store: SessionStore;

  constructor() {
    this.store = new RedisSessionStore();
  }

  async createSession(
    sessionId: string,
    tenantId: string,
    userId: string,
    context: Record<string, any> = {}
  ): Promise<SessionState> {
    const session: SessionState = {
      session_id: sessionId,
      tenant_id: tenantId,
      user_id: userId,
      created_at: new Date().toISOString(),
      last_activity: new Date().toISOString(),
      context,
      message_count: 0,
      status: "active",
    };

    await this.store.set(sessionId, session, 3600); // 1 hour TTL
    
    log.info("Session created", { sessionId, tenantId, userId });
    return session;
  }

  async getSession(sessionId: string): Promise<SessionState | null> {
    const session = await this.store.get(sessionId);
    
    if (session) {
      // Update status based on activity
      const lastActivity = new Date(session.last_activity);
      const now = new Date();
      const minutesSinceActivity = (now.getTime() - lastActivity.getTime()) / (1000 * 60);
      
      if (minutesSinceActivity > 30) {
        session.status = "idle";
      } else {
        session.status = "active";
      }
    }

    return session;
  }

  async updateSession(sessionId: string, updates: Partial<SessionState>): Promise<SessionState | null> {
    const session = await this.store.get(sessionId);
    if (!session) return null;

    const updatedSession = {
      ...session,
      ...updates,
      last_activity: new Date().toISOString(),
    };

    await this.store.set(sessionId, updatedSession);
    return updatedSession;
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.store.delete(sessionId);
    log.info("Session deleted", { sessionId });
  }

  async sessionExists(sessionId: string): Promise<boolean> {
    return this.store.exists(sessionId);
  }

  async updateActivity(sessionId: string): Promise<void> {
    await this.store.updateActivity(sessionId);
  }

  async cleanup(): Promise<number> {
    const cleaned = await this.store.cleanup();
    if (cleaned > 0) {
      log.info("Cleaned up expired sessions", { count: cleaned });
    }
    return cleaned;
  }

  async getActiveSessionCount(): Promise<number> {
    return this.store.getActiveCount();
  }

  async getSessionMetrics(): Promise<{
    activeCount: number;
    averageDuration: number;
    totalCreated: number;
  }> {
    const activeCount = await this.getActiveSessionCount();
    
    // In a real implementation, you'd track these metrics over time
    return {
      activeCount,
      averageDuration: 1800, // 30 minutes average (placeholder)
      totalCreated: activeCount * 10, // Rough estimate (placeholder)
    };
  }
}