/**
 * Item entity representing core domain object
 */
export interface Item {
  id: string;
  tenantId: string;
  displayId?: number;
  projectId: string;
  automationId: string;
  clientId: string;
  data: Record<string, any>;
  assignedTo: string;
  assignedBy: string;
  locked: boolean;
  lockedBy: string;
  priority: number;
  lastUpdatedBy: string;
  statusId: number;
  attempts: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

/**
 * Input for creating a new Item
 */
export interface CreateItemInput {
  tenantId: string;
  projectId: string;
  automationId?: string;
  clientId?: string;
  data?: Record<string, any>;
  assignedTo?: string;
  assignedBy?: string;
  priority?: number;
  statusId: number;
}

/**
 * Input for updating an existing Item
 */
export interface UpdateItemInput {
  data?: Record<string, any>;
  assignedTo?: string;
  assignedBy?: string;
  locked?: boolean;
  lockedBy?: string;
  priority?: number;
  lastUpdatedBy?: string;
  statusId?: number;
  attempts?: number;
}