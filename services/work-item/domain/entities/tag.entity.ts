/**
 * Tag entity - placeholder for future implementation
 * Will allow items to be tagged for categorization
 */
export interface Tag {
  id: string;
  name: string;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Input for creating a new Tag
 */
export interface CreateTagInput {
  name: string;
  organizationId: string;
}
