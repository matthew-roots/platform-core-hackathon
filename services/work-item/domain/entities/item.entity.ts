/**
 * Item entity representing core domain object
 */

import { IsUUID } from "@roots-ai/platform-types/validations";

/**
 * Embedded tag structure
 */
export interface EmbeddedTag {
  id: string;
  value: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Item {
  id: string & IsUUID;
  tenantId: string & IsUUID;
  displayId?: number;
  projectId: string & IsUUID;
  automationId: string & IsUUID;
  clientId: string;
  data: Record<string, any>;
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
  locked: boolean;
  lockedBy: string & IsUUID;
  priority: number;
  lastUpdatedBy: string & IsUUID;
  statusId: number;
  statusName: string;
  attempts: number;
  nextReviewDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
  tags: EmbeddedTag[];
}

/**
 * Input for creating a new Item
 */
export interface CreateItemInput {
  tenantId: string & IsUUID;
  projectId: string & IsUUID;
  automationId?: string & IsUUID;
  clientId?: string;
  data?: Record<string, any>;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  priority?: number;
  statusId: number;
  nextReviewDate?: Date | null;
  deletedAt?: Date | null;
}

/**
 * Input for updating an existing Item
 */
export interface UpdateItemInput {
  data?: Record<string, any>;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  locked?: boolean;
  lockedBy?: string & IsUUID;
  priority?: number;
  lastUpdatedBy?: string & IsUUID;
  statusId?: number;
  statusName?: string;
  attempts?: number;
  nextReviewDate?: Date | null;
  deletedAt?: Date | null;
}
