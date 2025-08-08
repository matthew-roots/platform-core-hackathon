/**
 * Tag service for managing tags on work items
 */

import { v7 as uuidv7 } from "uuid";
import { EmbeddedTag } from "@/work-item/domain/entities/item.entity";

export interface TagOperationResult {
  success: boolean;
  message?: string;
  tags?: EmbeddedTag[];
}

export interface ProjectTagSummary {
  tag: string;
  count: number;
  lastUsed: Date;
}

export class TagService {
  /**
   * Create a new tag for an item
   */
  static createTag(name: string): EmbeddedTag {
    const now = new Date();
    return {
      id: uuidv7(),
      value: name.trim().toLowerCase(),
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * Add a tag to an item's tags array
   */
  static addTagToItem(
    existingTags: EmbeddedTag[],
    tagName: string,
  ): EmbeddedTag[] {
    // Check if tag already exists on the item
    const tagExists = existingTags.some(
      (tag) => tag.value.toLowerCase() === tagName.toLowerCase(),
    );

    if (tagExists) {
      return existingTags; // No change if tag already exists
    }

    // Create new tag and add to existing tags
    const newTag = this.createTag(tagName);
    return [...existingTags, newTag];
  }

  /**
   * Remove tags from an item by tag IDs
   */
  static removeTagsFromItem(
    existingTags: EmbeddedTag[],
    tagIdsToRemove: string[],
  ): EmbeddedTag[] {
    return existingTags.filter((tag) => !tagIdsToRemove.includes(tag.id));
  }

  /**
   * Remove tags from an item by tag values
   */
  static removeTagsByValue(
    existingTags: EmbeddedTag[],
    tagValues: string[],
  ): EmbeddedTag[] {
    const normalizedValues = tagValues.map((v) => v.toLowerCase());
    return existingTags.filter(
      (tag) => !normalizedValues.includes(tag.value.toLowerCase()),
    );
  }

  /**
   * Update an existing tag's value
   */
  static updateTag(
    existingTags: EmbeddedTag[],
    tagId: string,
    newValue: string,
  ): EmbeddedTag[] {
    return existingTags.map((tag) => {
      if (tag.id === tagId) {
        return {
          ...tag,
          value: newValue.trim().toLowerCase(),
          updatedAt: new Date(),
        };
      }
      return tag;
    });
  }

  /**
   * Get unique tags from a collection of items for project-wide tag listing
   */
  static aggregateProjectTags(
    allItemTags: EmbeddedTag[][],
  ): ProjectTagSummary[] {
    const tagMap = new Map<string, { count: number; lastUsed: Date }>();

    allItemTags.forEach((itemTags) => {
      itemTags.forEach((tag) => {
        const tagValue = tag.value;
        const lastUsed = tag.updatedAt; // Already a Date object

        if (tagMap.has(tagValue)) {
          const existing = tagMap.get(tagValue)!;
          existing.count++;
          if (lastUsed > existing.lastUsed) {
            existing.lastUsed = lastUsed;
          }
        } else {
          tagMap.set(tagValue, { count: 1, lastUsed });
        }
      });
    });

    return Array.from(tagMap.entries())
      .map(([tag, data]) => ({
        tag,
        count: data.count,
        lastUsed: data.lastUsed,
      }))
      .sort((a, b) => b.count - a.count); // Sort by usage count descending
  }

  /**
   * Validate tag name
   */
  static validateTagName(name: string): { isValid: boolean; error?: string } {
    if (name === null || name === undefined || typeof name !== "string") {
      return { isValid: false, error: "Tag name is required" };
    }

    const trimmed = name.trim();

    if (trimmed.length === 0) {
      return { isValid: false, error: "Tag name cannot be empty" };
    }

    if (trimmed.length > 50) {
      return { isValid: false, error: "Tag name cannot exceed 50 characters" };
    }

    // Check for invalid characters (only allow alphanumeric, hyphens, underscores, and spaces)
    if (!/^[a-zA-Z0-9\s\-_]+$/.test(trimmed)) {
      return {
        isValid: false,
        error:
          "Tag name can only contain letters, numbers, spaces, hyphens, and underscores",
      };
    }

    return { isValid: true };
  }
}
