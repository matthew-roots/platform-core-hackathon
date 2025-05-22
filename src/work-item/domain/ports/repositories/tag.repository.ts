import { Tag, CreateTagInput } from "../../entities/tag.entity";

/**
 * Tag repository interface - placeholder for future implementation
 */
export interface TagRepository {
  create(data: CreateTagInput): Promise<Tag>;
  findById(id: string): Promise<Tag | null>;
  findByName(tenantId: string, name: string): Promise<Tag | null>;
  findAll(tenantId: string): Promise<Tag[]>;
  delete(id: string): Promise<void>;
  
  // Item tagging operations
  tagItem(itemId: string, tagId: string): Promise<void>;
  untagItem(itemId: string, tagId: string): Promise<void>;
  findTagsByItemId(itemId: string): Promise<Tag[]>;
  findItemsByTagId(tagId: string): Promise<string[]>; // Returns item IDs
}