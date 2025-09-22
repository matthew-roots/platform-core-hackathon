/**
 * Status entity representing workflow states
 */
export interface Status {
  id: number;
  name: string;
  description?: string;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Input for creating a new Status
 */
export interface CreateStatusInput {
  name: string;
  description?: string;
  organizationId: string;
}

/**
 * Input for updating an existing Status
 */
export interface UpdateStatusInput {
  name?: string;
  description?: string;
}
