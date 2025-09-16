/**
 * Document entity - placeholder for future implementation
 * Will hold document metadata for items
 */
export interface Document {
  id: string;
  itemId: string;
  name: string;
  contentType: string;
  size: number;
  url: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

/**
 * Input for creating a new Document
 */
export interface CreateDocumentInput {
  itemId: string;
  name: string;
  contentType: string;
  size: number;
  url: string;
}
