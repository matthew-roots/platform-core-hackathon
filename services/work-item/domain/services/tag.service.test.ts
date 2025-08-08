import { describe, it, expect, vi, beforeEach } from "vitest";
import { TagService, ProjectTagSummary } from "./tag.service";
import { EmbeddedTag } from "../entities/item.entity";
import { createTestEmbeddedTag } from "../../tests/fixtures/item.fixtures";

// Mock uuid to make tests deterministic
vi.mock("uuid", () => ({
  v7: vi.fn(() => "test-uuid-123"),
}));

describe("TagService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createTag", () => {
    it("should create a new tag with proper structure", () => {
      const tagName = "urgent";
      
      const result = TagService.createTag(tagName);
      
      expect(result).toMatchObject({
        id: "test-uuid-123",
        value: "urgent",
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      });
      expect(result.createdAt).toEqual(result.updatedAt);
    });

    it("should normalize tag name to lowercase and trimmed", () => {
      const tagName = "  URGENT  ";
      
      const result = TagService.createTag(tagName);
      
      expect(result.value).toBe("urgent");
    });

    it("should handle special characters in tag names", () => {
      const specialNames = [
        "high-priority",
        "needs_review",
        "bug fix",
        "feature-request",
      ];
      
      specialNames.forEach(name => {
        const result = TagService.createTag(name);
        expect(result.value).toBe(name.trim().toLowerCase());
      });
    });

    it("should generate unique IDs for different tags", async () => {
      // Import the mocked uuid function
      const { v7 } = await import("uuid");
      const mockUuid = vi.mocked(v7);
      
      // Set up sequential return values
      mockUuid
        .mockReturnValueOnce("id-1" as any)
        .mockReturnValueOnce("id-2" as any);
      
      const tag1 = TagService.createTag("tag1");
      const tag2 = TagService.createTag("tag2");
      
      expect(tag1.id).toBe("id-1");
      expect(tag2.id).toBe("id-2");
      expect(mockUuid).toHaveBeenCalledTimes(2);
    });
  });

  describe("addTagToItem", () => {
    it("should add a new tag to empty tags array", () => {
      const existingTags: EmbeddedTag[] = [];
      const tagName = "urgent";
      
      const result = TagService.addTagToItem(existingTags, tagName);
      
      expect(result).toHaveLength(1);
      expect(result[0].value).toBe("urgent");
    });

    it("should add a new tag to existing tags", () => {
      const existingTags = [createTestEmbeddedTag({ value: "bug" })];
      const tagName = "urgent";
      
      const result = TagService.addTagToItem(existingTags, tagName);
      
      expect(result).toHaveLength(2);
      expect(result.map(t => t.value)).toContain("urgent");
      expect(result.map(t => t.value)).toContain("bug");
    });

    it("should not add duplicate tags (case insensitive)", () => {
      const existingTags = [createTestEmbeddedTag({ value: "urgent" })];
      const tagName = "URGENT";
      
      const result = TagService.addTagToItem(existingTags, tagName);
      
      expect(result).toHaveLength(1);
      expect(result[0].value).toBe("urgent");
    });

    it("should preserve original tags when adding", () => {
      const originalTag = createTestEmbeddedTag({ 
        id: "original-id",
        value: "bug",
        createdAt: new Date("2024-01-01"),
      });
      const existingTags = [originalTag];
      
      const result = TagService.addTagToItem(existingTags, "feature");
      
      expect(result[0]).toEqual(originalTag); // Original unchanged
      expect(result[1].value).toBe("feature");
    });

    it("should handle whitespace in tag names", () => {
      const existingTags: EmbeddedTag[] = [];
      const tagName = "  high priority  ";
      
      const result = TagService.addTagToItem(existingTags, tagName);
      
      expect(result[0].value).toBe("high priority");
    });
  });

  describe("removeTagsFromItem", () => {
    it("should remove tags by ID", () => {
      const tags = [
        createTestEmbeddedTag({ id: "tag-1", value: "urgent" }),
        createTestEmbeddedTag({ id: "tag-2", value: "bug" }),
        createTestEmbeddedTag({ id: "tag-3", value: "feature" }),
      ];
      
      const result = TagService.removeTagsFromItem(tags, ["tag-2"]);
      
      expect(result).toHaveLength(2);
      expect(result.map(t => t.value)).toEqual(["urgent", "feature"]);
    });

    it("should remove multiple tags by ID", () => {
      const tags = [
        createTestEmbeddedTag({ id: "tag-1", value: "urgent" }),
        createTestEmbeddedTag({ id: "tag-2", value: "bug" }),
        createTestEmbeddedTag({ id: "tag-3", value: "feature" }),
      ];
      
      const result = TagService.removeTagsFromItem(tags, ["tag-1", "tag-3"]);
      
      expect(result).toHaveLength(1);
      expect(result[0].value).toBe("bug");
    });

    it("should return original array if no matching IDs", () => {
      const tags = [
        createTestEmbeddedTag({ id: "tag-1", value: "urgent" }),
        createTestEmbeddedTag({ id: "tag-2", value: "bug" }),
      ];
      
      const result = TagService.removeTagsFromItem(tags, ["non-existent"]);
      
      expect(result).toHaveLength(2);
      expect(result).toEqual(tags);
    });

    it("should handle empty removal list", () => {
      const tags = [createTestEmbeddedTag({ value: "urgent" })];
      
      const result = TagService.removeTagsFromItem(tags, []);
      
      expect(result).toEqual(tags);
    });
  });

  describe("removeTagsByValue", () => {
    it("should remove tags by value (case insensitive)", () => {
      const tags = [
        createTestEmbeddedTag({ value: "urgent" }),
        createTestEmbeddedTag({ value: "bug" }),
        createTestEmbeddedTag({ value: "feature" }),
      ];
      
      const result = TagService.removeTagsByValue(tags, ["BUG"]);
      
      expect(result).toHaveLength(2);
      expect(result.map(t => t.value)).toEqual(["urgent", "feature"]);
    });

    it("should remove multiple tags by value", () => {
      const tags = [
        createTestEmbeddedTag({ value: "urgent" }),
        createTestEmbeddedTag({ value: "bug" }),
        createTestEmbeddedTag({ value: "feature" }),
        createTestEmbeddedTag({ value: "documentation" }),
      ];
      
      const result = TagService.removeTagsByValue(tags, ["urgent", "DOCUMENTATION"]);
      
      expect(result).toHaveLength(2);
      expect(result.map(t => t.value)).toEqual(["bug", "feature"]);
    });

    it("should handle non-matching values", () => {
      const tags = [createTestEmbeddedTag({ value: "urgent" })];
      
      const result = TagService.removeTagsByValue(tags, ["non-existent"]);
      
      expect(result).toEqual(tags);
    });
  });

  describe("updateTag", () => {
    it("should update tag value by ID", () => {
      const tags = [
        createTestEmbeddedTag({ 
          id: "tag-1", 
          value: "old-value",
          createdAt: new Date("2024-01-01"),
          updatedAt: new Date("2024-01-01"),
        }),
        createTestEmbeddedTag({ id: "tag-2", value: "unchanged" }),
      ];
      
      const result = TagService.updateTag(tags, "tag-1", "  NEW-VALUE  ");
      
      expect(result).toHaveLength(2);
      expect(result[0].value).toBe("new-value");
      expect(result[0].updatedAt).not.toEqual(new Date("2024-01-01"));
      expect(result[1].value).toBe("unchanged"); // Unchanged
    });

    it("should preserve other properties when updating", () => {
      const originalTag = createTestEmbeddedTag({ 
        id: "tag-1",
        value: "old",
        createdAt: new Date("2024-01-01"),
      });
      const tags = [originalTag];
      
      const result = TagService.updateTag(tags, "tag-1", "new");
      
      expect(result[0].id).toBe("tag-1");
      expect(result[0].createdAt).toEqual(new Date("2024-01-01"));
      expect(result[0].value).toBe("new");
    });

    it("should not modify tags that don't match the ID", () => {
      const tags = [
        createTestEmbeddedTag({ id: "tag-1", value: "first" }),
        createTestEmbeddedTag({ id: "tag-2", value: "second" }),
      ];
      
      const result = TagService.updateTag(tags, "non-existent", "updated");
      
      expect(result).toEqual(tags);
    });

    it("should normalize the new value", () => {
      const tags = [createTestEmbeddedTag({ id: "tag-1", value: "old" })];
      
      const result = TagService.updateTag(tags, "tag-1", "  MIXED Case  ");
      
      expect(result[0].value).toBe("mixed case");
    });
  });

  describe("aggregateProjectTags", () => {
    it("should aggregate tags from multiple items", () => {
      const itemTags = [
        [
          createTestEmbeddedTag({ value: "urgent", updatedAt: new Date("2024-01-01") }),
          createTestEmbeddedTag({ value: "bug", updatedAt: new Date("2024-01-02") }),
        ],
        [
          createTestEmbeddedTag({ value: "urgent", updatedAt: new Date("2024-01-03") }),
          createTestEmbeddedTag({ value: "feature", updatedAt: new Date("2024-01-04") }),
        ],
      ];
      
      const result = TagService.aggregateProjectTags(itemTags);
      
      expect(result).toHaveLength(3);
      
      const urgentTag = result.find(t => t.tag === "urgent");
      expect(urgentTag?.count).toBe(2);
      expect(urgentTag?.lastUsed).toEqual(new Date("2024-01-03"));
      
      const bugTag = result.find(t => t.tag === "bug");
      expect(bugTag?.count).toBe(1);
      
      const featureTag = result.find(t => t.tag === "feature");
      expect(featureTag?.count).toBe(1);
    });

    it("should sort tags by usage count descending", () => {
      const itemTags = [
        [createTestEmbeddedTag({ value: "rare" })],
        [
          createTestEmbeddedTag({ value: "common" }),
          createTestEmbeddedTag({ value: "common" }),
        ],
        [
          createTestEmbeddedTag({ value: "very-common" }),
          createTestEmbeddedTag({ value: "very-common" }),
          createTestEmbeddedTag({ value: "common" }),
        ],
      ];
      
      const result = TagService.aggregateProjectTags(itemTags);
      
      expect(result[0].tag).toBe("common");
      expect(result[0].count).toBe(3);
      expect(result[1].tag).toBe("very-common");
      expect(result[1].count).toBe(2);
      expect(result[2].tag).toBe("rare");
      expect(result[2].count).toBe(1);
    });

    it("should handle empty item collections", () => {
      const result = TagService.aggregateProjectTags([]);
      
      expect(result).toEqual([]);
    });

    it("should handle items with no tags", () => {
      const itemTags: EmbeddedTag[][] = [[], [], []];
      
      const result = TagService.aggregateProjectTags(itemTags);
      
      expect(result).toEqual([]);
    });

    it("should track latest usage date for duplicate tags", () => {
      const itemTags = [
        [createTestEmbeddedTag({ 
          value: "urgent", 
          updatedAt: new Date("2024-01-01") 
        })],
        [createTestEmbeddedTag({ 
          value: "urgent", 
          updatedAt: new Date("2024-01-05") 
        })],
        [createTestEmbeddedTag({ 
          value: "urgent", 
          updatedAt: new Date("2024-01-03") 
        })],
      ];
      
      const result = TagService.aggregateProjectTags(itemTags);
      
      expect(result).toHaveLength(1);
      expect(result[0].tag).toBe("urgent");
      expect(result[0].count).toBe(3);
      expect(result[0].lastUsed).toEqual(new Date("2024-01-05"));
    });
  });

  describe("validateTagName", () => {
    it("should validate correct tag names", () => {
      const validNames = [
        "urgent",
        "high-priority",
        "needs_review",
        "bug fix",
        "feature-request-123",
        "ABC123",
        "test_tag_name",
      ];
      
      validNames.forEach(name => {
        const result = TagService.validateTagName(name);
        expect(result.isValid).toBe(true);
        expect(result.error).toBeUndefined();
      });
    });

    it("should reject empty or whitespace-only names", () => {
      const invalidNames = ["", "   ", "\t", "\n"];
      
      invalidNames.forEach(name => {
        const result = TagService.validateTagName(name);
        expect(result.isValid).toBe(false);
        expect(result.error).toBe("Tag name cannot be empty");
      });
    });

    it("should reject null or undefined names", () => {
      const result1 = TagService.validateTagName(null as any);
      const result2 = TagService.validateTagName(undefined as any);
      
      expect(result1.isValid).toBe(false);
      expect(result1.error).toBe("Tag name is required");
      
      expect(result2.isValid).toBe(false);
      expect(result2.error).toBe("Tag name is required");
    });

    it("should reject non-string values", () => {
      const nonStringValues = [123, {}, [], true];
      
      nonStringValues.forEach(value => {
        const result = TagService.validateTagName(value as any);
        expect(result.isValid).toBe(false);
        expect(result.error).toBe("Tag name is required");
      });
    });

    it("should reject names exceeding 50 characters", () => {
      const longName = "a".repeat(51);
      
      const result = TagService.validateTagName(longName);
      
      expect(result.isValid).toBe(false);
      expect(result.error).toBe("Tag name cannot exceed 50 characters");
    });

    it("should accept names with exactly 50 characters", () => {
      const maxLengthName = "a".repeat(50);
      
      const result = TagService.validateTagName(maxLengthName);
      
      expect(result.isValid).toBe(true);
    });

    it("should reject names with invalid characters", () => {
      const invalidNames = [
        "tag@name",
        "tag#hash",
        "tag$dollar",
        "tag%percent",
        "tag*asterisk",
        "tag+plus",
        "tag=equals",
        "tag[bracket]",
        "tag{brace}",
        "tag|pipe",
        "tag\\backslash",
        "tag:colon",
        "tag;semicolon",
        "tag\"quote",
        "tag'apostrophe",
        "tag<less>",
        "tag,comma",
        "tag.period",
        "tag?question",
        "tag/slash",
      ];
      
      invalidNames.forEach(name => {
        const result = TagService.validateTagName(name);
        expect(result.isValid).toBe(false);
        expect(result.error).toBe(
          "Tag name can only contain letters, numbers, spaces, hyphens, and underscores"
        );
      });
    });

    it("should trim whitespace before validation", () => {
      const result = TagService.validateTagName("  valid-tag  ");
      
      expect(result.isValid).toBe(true);
    });

    it("should validate Unicode letters", () => {
      const unicodeNames = [
        "café",
        "naïve", 
        "résumé",
        "piñata",
      ];
      
      // Note: Current implementation only allows ASCII characters
      unicodeNames.forEach(name => {
        const result = TagService.validateTagName(name);
        expect(result.isValid).toBe(false);
      });
    });
  });
});