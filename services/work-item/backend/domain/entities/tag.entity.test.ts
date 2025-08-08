import { describe, it, expect } from "vitest";
import { Tag } from "./tag.entity";
import { createTestTag, TEST_TAG_IDS } from "../../tests/fixtures/item.fixtures";

describe("Tag Entity", () => {
  describe("Tag Creation", () => {
    it("should create a valid tag with required fields", () => {
      const tag: Tag = {
        id: TEST_TAG_IDS.TAG_URGENT,
        name: "urgent",
        tenantId: "test-tenant-id",
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      
      expect(tag.id).toBe(TEST_TAG_IDS.TAG_URGENT);
      expect(tag.name).toBe("urgent");
      expect(tag.tenantId).toBe("test-tenant-id");
    });

    it("should create tags with different names", () => {
      const tags = [
        createTestTag({ id: TEST_TAG_IDS.TAG_URGENT, name: "urgent" }),
        createTestTag({ id: TEST_TAG_IDS.TAG_BUG, name: "bug" }),
        createTestTag({ id: TEST_TAG_IDS.TAG_FEATURE, name: "feature" }),
        createTestTag({ id: TEST_TAG_IDS.TAG_REVIEW, name: "review" }),
      ];
      
      tags.forEach((tag) => {
        expect(tag.id).toBeDefined();
        expect(tag.name).toBeDefined();
        expect(typeof tag.name).toBe("string");
      });
      
      // Check uniqueness
      const tagIds = new Set(tags.map(t => t.id));
      const tagNames = new Set(tags.map(t => t.name));
      expect(tagIds.size).toBe(tags.length);
      expect(tagNames.size).toBe(tags.length);
    });
  });

  describe("Tag Name Validation", () => {
    it("should handle lowercase tag names", () => {
      const tag = createTestTag({ name: "urgent" });
      expect(tag.name).toBe("urgent");
    });

    it("should handle tag names with hyphens", () => {
      const tag = createTestTag({ name: "high-priority" });
      expect(tag.name).toBe("high-priority");
    });

    it("should handle tag names with underscores", () => {
      const tag = createTestTag({ name: "needs_review" });
      expect(tag.name).toBe("needs_review");
    });

    it("should handle numeric tag names", () => {
      const tag = createTestTag({ name: "2024" });
      expect(tag.name).toBe("2024");
    });

    it("should handle alphanumeric tag names", () => {
      const tag = createTestTag({ name: "sprint-23" });
      expect(tag.name).toBe("sprint-23");
    });
  });

  describe("Tag ID", () => {
    it("should have unique tag IDs", () => {
      const tag1 = createTestTag({ id: "tag-id-1" });
      const tag2 = createTestTag({ id: "tag-id-2" });
      const tag3 = createTestTag({ id: "tag-id-3" });
      
      expect(tag1.id).not.toBe(tag2.id);
      expect(tag2.id).not.toBe(tag3.id);
      expect(tag1.id).not.toBe(tag3.id);
    });

    it("should accept UUID format tag IDs", () => {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const tag = createTestTag();
      
      expect(tag.id).toMatch(uuidRegex);
    });
  });

  describe("Tag Collections", () => {
    it("should work in arrays", () => {
      const tags: Tag[] = [
        createTestTag({ id: TEST_TAG_IDS.TAG_URGENT, name: "urgent" }),
        createTestTag({ id: TEST_TAG_IDS.TAG_BUG, name: "bug" }),
      ];
      
      expect(tags).toHaveLength(2);
      expect(tags[0].name).toBe("urgent");
      expect(tags[1].name).toBe("bug");
    });

    it("should work with Set for unique tags", () => {
      const tagSet = new Set<string>();
      const tags = [
        createTestTag({ id: "1", name: "urgent" }),
        createTestTag({ id: "2", name: "bug" }),
        createTestTag({ id: "3", name: "urgent" }), // Duplicate name
      ];
      
      tags.forEach(tag => tagSet.add(tag.name));
      
      expect(tagSet.size).toBe(2); // Only 2 unique tag names
      expect(tagSet.has("urgent")).toBe(true);
      expect(tagSet.has("bug")).toBe(true);
    });
  });

  describe("Tag Comparison", () => {
    it("should allow comparison by ID", () => {
      const tag1 = createTestTag({ id: "tag-1", name: "urgent" });
      const tag2 = createTestTag({ id: "tag-1", name: "urgent" });
      const tag3 = createTestTag({ id: "tag-2", name: "urgent" });
      
      expect(tag1.id === tag2.id).toBe(true);
      expect(tag1.id === tag3.id).toBe(false);
    });

    it("should allow comparison by name", () => {
      const tag1 = createTestTag({ id: "tag-1", name: "urgent" });
      const tag2 = createTestTag({ id: "tag-2", name: "urgent" });
      const tag3 = createTestTag({ id: "tag-3", name: "bug" });
      
      expect(tag1.name === tag2.name).toBe(true);
      expect(tag1.name === tag3.name).toBe(false);
    });
  });

  describe("Tag Edge Cases", () => {
    it("should handle empty string tag name", () => {
      const tag = createTestTag({ name: "" });
      expect(tag.name).toBe("");
    });

    it("should handle very long tag names", () => {
      const longName = "a".repeat(100);
      const tag = createTestTag({ name: longName });
      expect(tag.name).toBe(longName);
      expect(tag.name.length).toBe(100);
    });

    it("should handle special characters in tag names", () => {
      const specialNames = [
        "tag-with-dash",
        "tag_with_underscore",
        "tag.with.dots",
        "tag:with:colons",
        "tag/with/slashes",
      ];
      
      specialNames.forEach(name => {
        const tag = createTestTag({ name: name });
        expect(tag.name).toBe(name);
      });
    });
  });
});