/**
 * Item entity representing core domain object
 */

import { IsUUID } from "@/types/validations";
import { ItemStatus } from "@/db/client/enums";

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
  orgId: string & IsUUID;
  displayId: number;
  projectId: string & IsUUID;
  assignedTo: string & IsUUID;
  assignedBy: string & IsUUID;
  lastUpdatedBy: string & IsUUID;
  status: ItemStatus;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
  tags: EmbeddedTag[];
  files?: ItemFile[];
}

/**
 * Input for creating a new Item
 */
export interface CreateItemInput {
  tenantId: string & IsUUID;
  orgId: string & IsUUID;
  projectId: string & IsUUID;
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  status: ItemStatus;
  deletedAt?: Date | null;
}

/**
 * Input for updating an existing Item
 */
export interface UpdateItemInput {
  assignedTo?: string & IsUUID;
  assignedBy?: string & IsUUID;
  lastUpdatedBy?: string & IsUUID;
  status?: ItemStatus;
  deletedAt?: Date | null;
}

/**
 * Embedded file structure for items
 */
export interface ItemFile {
  id: string & IsUUID;
  workspaceId: string & IsUUID;
  filename: string;
  originalFilename: string;
  mimeType: string;
  fileSize: bigint;
  processedAt?: Date | null;
}
