import {
  Document,
  CreateDocumentInput,
} from "@/services/work-item/backend/domain/entities/document.entity";

/**
 * Document repository interface - placeholder for future implementation
 */
export interface DocumentRepository {
  create(data: CreateDocumentInput): Promise<Document>;
  findById(id: string): Promise<Document | null>;
  findByItemId(itemId: string): Promise<Document[]>;
  delete(id: string): Promise<void>;
}
