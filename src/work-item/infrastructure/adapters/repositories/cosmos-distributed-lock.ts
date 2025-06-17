import { CosmosClient, Container } from '@azure/cosmos';
import { v4 as uuidv4 } from 'uuid';

/**
 * Distributed lock document structure
 */
interface LockDocument {
  id: string;
  lockType: 'work-item-queue';
  resourceId: string; // The work item ID being locked
  ownerId: string; // User ID who owns the lock
  tenantId: string;
  expiresAt: Date;
  createdAt: Date;
  ttl?: number; // TTL in seconds for auto-cleanup
}

/**
 * Distributed lock implementation using Cosmos DB
 * Based on Microsoft's distributed lock pattern
 */
export class CosmosDistributedLock {
  private locksContainer: Container;
  private readonly lockTtlSeconds = 300; // 5 minutes default TTL

  constructor(cosmosClient: CosmosClient, databaseId: string = 'WorkItemManager') {
    const database = cosmosClient.database(databaseId);
    this.locksContainer = database.container('Locks');
  }

  /**
   * Acquire a distributed lock for a work item
   * Returns true if lock was acquired, false if already locked
   */
  async acquireLock(
    resourceId: string, 
    ownerId: string, 
    tenantId: string,
    ttlSeconds: number = this.lockTtlSeconds
  ): Promise<boolean> {
    const lockId = `work-item-${resourceId}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + (ttlSeconds * 1000));

    const lockDoc: LockDocument = {
      id: lockId,
      lockType: 'work-item-queue',
      resourceId,
      ownerId,
      tenantId,
      expiresAt,
      createdAt: now,
      ttl: ttlSeconds
    };

    try {
      // Try to create the lock document
      // This will fail if the document already exists (lock already held)
      await this.locksContainer.items.create(lockDoc);
      console.log(`Lock acquired for work item ${resourceId} by ${ownerId}`);
      return true;
    } catch (error: any) {
      if (error.code === 409) {
        // Conflict - lock already exists
        console.log(`Lock already exists for work item ${resourceId}`);
        
        // Check if the existing lock has expired
        try {
          const { resource: existingLock } = await this.locksContainer
            .item(lockId, tenantId)
            .read<LockDocument>();
          
          if (existingLock && new Date(existingLock.expiresAt) < now) {
            // Lock has expired, try to replace it
            console.log(`Existing lock for ${resourceId} has expired, attempting to replace`);
            return await this.replaceLock(lockId, tenantId, lockDoc);
          }
        } catch (readError) {
          // If we can't read the existing lock, assume it's still valid
          console.log(`Could not read existing lock for ${resourceId}`);
        }
        
        return false;
      }
      throw error;
    }
  }

  /**
   * Release a distributed lock
   */
  async releaseLock(resourceId: string, ownerId: string, tenantId: string): Promise<boolean> {
    const lockId = `work-item-${resourceId}`;
    
    try {
      const { resource: existingLock } = await this.locksContainer
        .item(lockId, tenantId)
        .read<LockDocument>();
      
      if (!existingLock) {
        console.log(`No lock found for work item ${resourceId}`);
        return true; // Lock doesn't exist, consider it released
      }
      
      if (existingLock.ownerId !== ownerId) {
        console.log(`Lock for ${resourceId} is owned by ${existingLock.ownerId}, not ${ownerId}`);
        return false; // Can't release someone else's lock
      }
      
      await this.locksContainer.item(lockId, tenantId).delete();
      console.log(`Lock released for work item ${resourceId} by ${ownerId}`);
      return true;
    } catch (error: any) {
      if (error.code === 404) {
        // Lock doesn't exist, consider it released
        return true;
      }
      throw error;
    }
  }

  /**
   * Check if a resource is locked
   */
  async isLocked(resourceId: string, tenantId: string): Promise<boolean> {
    const lockId = `work-item-${resourceId}`;
    
    try {
      const { resource: existingLock } = await this.locksContainer
        .item(lockId, tenantId)
        .read<LockDocument>();
      
      if (!existingLock) {
        return false;
      }
      
      // Check if lock has expired
      if (new Date(existingLock.expiresAt) < new Date()) {
        console.log(`Lock for ${resourceId} has expired`);
        // Try to clean up expired lock
        try {
          await this.locksContainer.item(lockId, tenantId).delete();
        } catch (deleteError) {
          // Ignore deletion errors
        }
        return false;
      }
      
      return true;
    } catch (error: any) {
      if (error.code === 404) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Replace an expired lock using optimistic concurrency
   */
  private async replaceLock(
    lockId: string, 
    tenantId: string, 
    newLockDoc: LockDocument
  ): Promise<boolean> {
    try {
      const { resource: existingLock, etag } = await this.locksContainer
        .item(lockId, tenantId)
        .read<LockDocument>();
      
      if (!existingLock) {
        return false;
      }
      
      // Double-check expiration
      if (new Date(existingLock.expiresAt) >= new Date()) {
        console.log(`Lock for ${existingLock.resourceId} is still valid`);
        return false;
      }
      
      // Try to replace the expired lock atomically
      await this.locksContainer
        .item(lockId, tenantId)
        .replace(newLockDoc, {
          accessCondition: {
            type: 'IfMatch',
            condition: etag
          }
        });
      
      console.log(`Replaced expired lock for work item ${existingLock.resourceId}`);
      return true;
    } catch (error: any) {
      if (error.code === 412) {
        // Precondition failed - someone else replaced the lock
        console.log(`Lock was replaced by another process for ${newLockDoc.resourceId}`);
        return false;
      }
      throw error;
    }
  }

  /**
   * Extend an existing lock
   */
  async extendLock(
    resourceId: string, 
    ownerId: string, 
    tenantId: string,
    additionalSeconds: number = this.lockTtlSeconds
  ): Promise<boolean> {
    const lockId = `work-item-${resourceId}`;
    
    try {
      const { resource: existingLock, etag } = await this.locksContainer
        .item(lockId, tenantId)
        .read<LockDocument>();
      
      if (!existingLock || existingLock.ownerId !== ownerId) {
        return false;
      }
      
      const newExpiresAt = new Date(Date.now() + (additionalSeconds * 1000));
      
      await this.locksContainer
        .item(lockId, tenantId)
        .replace({
          ...existingLock,
          expiresAt: newExpiresAt,
          ttl: additionalSeconds
        }, {
          accessCondition: {
            type: 'IfMatch',
            condition: etag
          }
        });
      
      console.log(`Extended lock for work item ${resourceId} by ${additionalSeconds} seconds`);
      return true;
    } catch (error: any) {
      if (error.code === 412) {
        // Precondition failed
        return false;
      }
      throw error;
    }
  }
}
