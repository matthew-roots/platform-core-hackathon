import { Item } from "@/services/work-item/backend/domain/entities/item.entity";
import { NextItemFilters } from "@/services/work-item/backend/domain/ports/repositories/item.repository";

/**
 * Domain service for tag filtering logic
 * Contains business rules for how tags should be matched
 */
export class TagFilteringService {
  /**
   * Apply tag filtering to a list of items
   * This contains the business logic for tag matching
   */
  static filterItemsByTags(items: Item[], filters: NextItemFilters): Item[] {
    return items.filter((item) => {
      const itemTags = item.tags || [];

      // Check include filters - item must have ALL specified tags
      if (filters.tagsInclude && filters.tagsInclude.length > 0) {
        const hasAllIncludedTags = filters.tagsInclude.every((requiredTag) => {
          return itemTags.some((itemTag) => {
            return this.doesTagMatch(itemTag.value, requiredTag);
          });
        });

        if (!hasAllIncludedTags) {
          return false;
        }
      }

      // Check exclude filters - item must NOT have ANY specified tags
      if (filters.tagsExclude && filters.tagsExclude.length > 0) {
        const hasAnyExcludedTag = filters.tagsExclude.some((excludedTag) => {
          return itemTags.some((itemTag) => {
            return this.doesTagMatch(itemTag.value, excludedTag);
          });
        });

        if (hasAnyExcludedTag) {
          return false;
        }
      }

      return true;
    });
  }

  /**
   * Check if a tag value matches a pattern
   * Handles wildcard patterns according to business rules
   */
  private static doesTagMatch(tagValue: string, pattern: string): boolean {
    const normalizedTag = tagValue.toLowerCase();
    const normalizedPattern = pattern.toLowerCase();

    if (normalizedPattern.startsWith("*") && normalizedPattern.endsWith("*")) {
      // Contains pattern: *automation* -> automation
      const containsValue = normalizedPattern.slice(1, -1);
      return normalizedTag.includes(containsValue);
    } else if (normalizedPattern.startsWith("*")) {
      // Ends with pattern: *ready -> ready
      const endsWithValue = normalizedPattern.slice(1);
      return normalizedTag.endsWith(endsWithValue);
    } else if (normalizedPattern.endsWith("*")) {
      // Starts with pattern: client* -> client
      const startsWithValue = normalizedPattern.slice(0, -1);
      return normalizedTag.startsWith(startsWithValue);
    } else {
      // Exact match
      return normalizedTag === normalizedPattern;
    }
  }

  /**
   * Sort items by priority and creation date according to business rules
   */
  static sortItemsByPriority(items: Item[]): Item[] {
    return items.sort((a, b) => {
      // Priority ASC (lower number = higher priority)
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      // Then by creation date ASC (older items first)
      // Handle both Date objects and string dates
      const aDate =
        a.createdAt instanceof Date ? a.createdAt : new Date(a.createdAt);
      const bDate =
        b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt);
      return aDate.getTime() - bDate.getTime();
    });
  }
}
