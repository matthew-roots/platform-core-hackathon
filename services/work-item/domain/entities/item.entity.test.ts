import { describe, it, expect } from "vitest";
import { Item, EmbeddedTag } from "./item.entity";
import { createTestItem, createTestEmbeddedTag } from "../../tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "../../../../../tests/utils/uuid-helpers";

describe("Item Entity", () => {
  describe("Item Creation", () => {
    it("should create a valid item with all required fields", () => {
      const item = createTestItem();
      
      expect(item.id).toBeDefined();
      expect(item.tenantId).toBe(TEST_UUIDS.TENANT_1);
      expect(item.projectId).toBe(TEST_UUIDS.PROJECT_1);
      expect(item.displayId).toBe(1);
      expect(item.priority).toBe(5);
      expect(item.statusId).toBe(1);
      expect(item.statusName).toBe("To Do");
      expect(item.locked).toBe(false);
      expect(item.createdAt).toBeDefined();
    });

    it("should create an item with embedded tags", () => {
      const tags = [createTestEmbeddedTag()];
      const item = createTestItem({ tags });
      
      expect(item.tags).toHaveLength(1);
      expect(item.tags[0].value).toBe("urgent");
    });
  });

  describe("Item Locking", () => {
    it("should create a locked item", () => {
      const item = createTestItem({
        locked: true,
        lockedBy: TEST_UUIDS.USER_2,
      });
      
      expect(item.locked).toBe(true);
      expect(item.lockedBy).toBe(TEST_UUIDS.USER_2);
    });

    it("should allow unlocked items", () => {
      const item = createTestItem({
        locked: false,
      });
      
      expect(item.locked).toBe(false);
    });
  });

  describe("Item Priority", () => {
    it("should accept priority values", () => {
      const priorities = [1, 5, 10];
      
      priorities.forEach(priority => {
        const item = createTestItem({ priority });
        expect(item.priority).toBe(priority);
      });
    });
  });

  describe("Item Status", () => {
    it("should have valid status information", () => {
      const item = createTestItem({
        statusId: 2,
        statusName: "In Progress",
      });
      
      expect(item.statusId).toBe(2);
      expect(item.statusName).toBe("In Progress");
    });
  });

  describe("Item Data Field", () => {
    it("should store arbitrary JSON data", () => {
      const complexData = {
        nested: {
          field: "value",
          array: [1, 2, 3],
        },
        boolean: true,
        number: 42,
      };
      
      const item = createTestItem({ data: complexData });
      
      expect(item.data).toEqual(complexData);
    });

    it("should handle empty data object", () => {
      const item = createTestItem({ data: {} });
      
      expect(item.data).toEqual({});
    });
  });

  describe("Item Assignment", () => {
    it("should track assigned users", () => {
      const item = createTestItem({ 
        assignedTo: TEST_UUIDS.USER_2,
        assignedBy: TEST_UUIDS.USER_1,
      });
      
      expect(item.assignedTo).toBe(TEST_UUIDS.USER_2);
      expect(item.assignedBy).toBe(TEST_UUIDS.USER_1);
    });
  });

  describe("Item with Tags", () => {
    it("should support multiple embedded tags", () => {
      const tags: EmbeddedTag[] = [
        createTestEmbeddedTag({ id: "tag-1", value: "urgent" }),
        createTestEmbeddedTag({ id: "tag-2", value: "bug" }),
        createTestEmbeddedTag({ id: "tag-3", value: "feature" }),
      ];
      
      const item = createTestItem({ tags });
      
      expect(item.tags).toHaveLength(3);
      expect(item.tags.map(t => t.value)).toEqual(["urgent", "bug", "feature"]);
    });

    it("should handle empty tags array", () => {
      const item = createTestItem({ tags: [] });
      
      expect(item.tags).toEqual([]);
    });
  });

  describe("Item Display ID", () => {
    it("should have unique display IDs", () => {
      const item1 = createTestItem({ displayId: 1 });
      const item2 = createTestItem({ displayId: 2 });
      const item3 = createTestItem({ displayId: 3 });
      
      expect(item1.displayId).toBe(1);
      expect(item2.displayId).toBe(2);
      expect(item3.displayId).toBe(3);
    });
  });

  describe("Item Attempts", () => {
    it("should track processing attempts", () => {
      const item = createTestItem({ attempts: 3 });
      
      expect(item.attempts).toBe(3);
    });
  });

  describe("Item Review Date", () => {
    it("should support next review date", () => {
      const reviewDate = new Date("2024-12-31");
      const item = createTestItem({ nextReviewDate: reviewDate });
      
      expect(item.nextReviewDate).toEqual(reviewDate);
    });

    it("should allow null review date", () => {
      const item = createTestItem({ nextReviewDate: null });
      
      expect(item.nextReviewDate).toBeNull();
    });
  });
});