/**
 * Response Cache Utility
 * Implements caching for LLM responses with intelligent invalidation
 */

import crypto from "crypto";
import log from "encore.dev/log";

export interface CacheEntry<T> {
  key: string;
  value: T;
  timestamp: number;
  ttl: number;
  metadata?: Record<string, any>;
}

export interface CacheStats {
  hits: number;
  misses: number;
  size: number;
  hitRate: number;
}

export class ResponseCache<T = any> {
  private cache = new Map<string, CacheEntry<T>>();
  private stats = { hits: 0, misses: 0 };
  private maxSize: number;
  private defaultTtl: number;

  constructor(maxSize: number = 1000, defaultTtl: number = 3600) {
    this.maxSize = maxSize;
    this.defaultTtl = defaultTtl * 1000; // Convert to milliseconds
  }

  /**
   * Generate a cache key from input parameters
   */
  generateKey(input: Record<string, any>): string {
    // Sort keys to ensure consistent hashing
    const sortedInput = Object.keys(input)
      .sort()
      .reduce((obj, key) => {
        obj[key] = input[key];
        return obj;
      }, {} as Record<string, any>);

    const inputString = JSON.stringify(sortedInput);
    return crypto.createHash('sha256').update(inputString).digest('hex');
  }

  /**
   * Get cached response
   */
  get(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      this.stats.misses++;
      return null;
    }

    // Check if entry has expired
    if (Date.now() > entry.timestamp + entry.ttl) {
      this.cache.delete(key);
      this.stats.misses++;
      return null;
    }

    this.stats.hits++;
    log.debug("Cache hit", { key, age: Date.now() - entry.timestamp });
    return entry.value;
  }

  /**
   * Set cached response
   */
  set(key: string, value: T, ttl?: number, metadata?: Record<string, any>): void {
    // Evict oldest entries if cache is full
    if (this.cache.size >= this.maxSize) {
      this.evictOldest();
    }

    const entry: CacheEntry<T> = {
      key,
      value,
      timestamp: Date.now(),
      ttl: ttl ? ttl * 1000 : this.defaultTtl,
      metadata
    };

    this.cache.set(key, entry);
    log.debug("Cache set", { key, ttl: entry.ttl, size: this.cache.size });
  }

  /**
   * Delete cached entry
   */
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
    this.stats = { hits: 0, misses: 0 };
    log.info("Cache cleared");
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    const total = this.stats.hits + this.stats.misses;
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      size: this.cache.size,
      hitRate: total > 0 ? this.stats.hits / total : 0
    };
  }

  /**
   * Cleanup expired entries
   */
  cleanup(): number {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.timestamp + entry.ttl) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      log.info("Cache cleanup completed", { cleaned, remaining: this.cache.size });
    }

    return cleaned;
  }

  /**
   * Evict oldest entries when cache is full
   */
  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldestTime = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
      log.debug("Evicted oldest cache entry", { key: oldestKey });
    }
  }

  /**
   * Check if cache contains key (without updating stats)
   */
  has(key: string): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;
    
    return Date.now() <= entry.timestamp + entry.ttl;
  }

  /**
   * Get cache entry with metadata
   */
  getEntry(key: string): CacheEntry<T> | null {
    const entry = this.cache.get(key);
    
    if (!entry) return null;
    
    if (Date.now() > entry.timestamp + entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry;
  }

  /**
   * Invalidate cache entries by pattern
   */
  invalidateByPattern(pattern: RegExp): number {
    let invalidated = 0;
    
    for (const [key] of this.cache.entries()) {
      if (pattern.test(key)) {
        this.cache.delete(key);
        invalidated++;
      }
    }

    if (invalidated > 0) {
      log.info("Cache invalidated by pattern", { pattern: pattern.source, count: invalidated });
    }

    return invalidated;
  }

  /**
   * Invalidate cache entries by metadata criteria
   */
  invalidateByMetadata(criteria: Record<string, any>): number {
    let invalidated = 0;
    
    for (const [key, entry] of this.cache.entries()) {
      if (entry.metadata && this.matchesCriteria(entry.metadata, criteria)) {
        this.cache.delete(key);
        invalidated++;
      }
    }

    if (invalidated > 0) {
      log.info("Cache invalidated by metadata", { criteria, count: invalidated });
    }

    return invalidated;
  }

  /**
   * Check if metadata matches criteria
   */
  private matchesCriteria(metadata: Record<string, any>, criteria: Record<string, any>): boolean {
    return Object.entries(criteria).every(([key, value]) => metadata[key] === value);
  }

  /**
   * Get memory usage estimate
   */
  getMemoryUsage(): { entries: number; estimatedBytes: number } {
    let estimatedBytes = 0;
    
    for (const entry of this.cache.values()) {
      // Rough estimate of memory usage
      estimatedBytes += JSON.stringify(entry).length * 2; // UTF-16 encoding
    }

    return {
      entries: this.cache.size,
      estimatedBytes
    };
  }
}