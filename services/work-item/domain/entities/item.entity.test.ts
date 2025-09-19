import { describe, it, expect } from "vitest";
import { EmbeddedTag } from "./item.entity";
import {
  createTestItem,
  createTestEmbeddedTag,
} from "../../tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { ItemStatus } from "@/db/client/enums";

describe("Item Entity", () => {
  describe("Item Creation", () => {
    it("should create a valid item with all required fields", () => {
      const item = createTestItem();

      expect(item.id).toBeDefined();
      expect(item.organizationId).toBe(TEST_UUIDS.ORGANIZATION_1);
      expect(item.projectId).toBe(TEST_UUIDS.PROJECT_1);
      expect(item.displayId).toBe(1);
      expect(item.status).toBe(ItemStatus.QUEUED);
      expect(item.createdAt).toBeDefined();
    });

    it("should create an item with embedded tags", () => {
      const tags = [createTestEmbeddedTag()];
      const item = createTestItem({ tags });

      expect(item.tags).toHaveLength(1);
      expect(item.tags[0].value).toBe("urgent");
    });
  });

  describe("Item Status", () => {
    it("should have valid status information", () => {
      const item = createTestItem({
        status: ItemStatus.IN_PROGRESS,
      });

      expect(item.status).toBe(ItemStatus.IN_PROGRESS);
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
      expect(item.tags.map((t) => t.value)).toEqual([
        "urgent",
        "bug",
        "feature",
      ]);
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
});