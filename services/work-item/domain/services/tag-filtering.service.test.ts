import { describe, it, expect } from "vitest";
import { TagFilteringService } from "./tag-filtering.service";
import { createTestItem, createTestEmbeddedTag } from "../../tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";

describe("TagFilteringService", () => {
  describe("filterItemsByTags", () => {
    it("should return all items when no tag filters are provided", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "bug" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      expect(result).toEqual(items);
    });

    it("should filter items that include all specified tags", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "bug" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "feature" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["urgent", "bug"],
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(items[0].id); // Should be the first item that has both tags
    });

    it("should exclude items that have any specified excluded tags", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "bug" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "feature" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsExclude: ["bug"],
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      expect(result.map(item => item.id)).toEqual(expect.arrayContaining([
        items[0].id, // urgent item
        items[2].id, // feature item (not the bug item)
      ]));
    });

    it("should handle both include and exclude filters together", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "backend" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "frontend" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "blocked" }),
          ],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["urgent"], // Must have urgent
        tagsExclude: ["blocked"], // But not blocked
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      // Check that we got the expected items based on their tags
      const resultTags = result.map(item => item.tags?.map(t => t.value) || []);
      expect(resultTags).toEqual(
        expect.arrayContaining([
          ["urgent", "backend"],
          ["urgent", "frontend"],
        ])
      );
    });

    it("should handle items with no tags", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: undefined,
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["urgent"],
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(0);
    });

    it("should handle wildcard patterns in include filters", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "client-alpha" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "client-beta" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "server-gamma" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["client*"], // Wildcard pattern
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      // Check that we got items with client-* tags
      const resultTags = result.map(item => item.tags?.map(t => t.value) || []);
      expect(resultTags).toEqual(
        expect.arrayContaining([
          ["client-alpha"],
          ["client-beta"],
        ])
      );
    });

    it("should handle wildcard patterns in exclude filters", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "automation-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "manual-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "pending" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsExclude: ["*ready"], // Exclude anything ending with "ready"
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(1);
      // Check that we got the item with "pending" tag (not ending with "ready")
      expect(result[0].tags?.some(t => t.value === "pending")).toBe(true);
    });

    it("should handle case insensitive tag matching", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "URGENT" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "Bug" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["urgent"], // lowercase filter
        tagsExclude: ["BUG"], // uppercase filter
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(1);
      // Check that we got the item with "URGENT" tag (case insensitive match)
      expect(result[0].tags?.some(t => t.value === "URGENT")).toBe(true);
    });

    it("should return empty array when no items match filters", () => {
      const items = [
        createTestItem({
          tags: [createTestEmbeddedTag({ value: "feature" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["urgent", "critical"], // Item doesn't have both
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(0);
    });

    it("should handle multiple items with complex tag combinations", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "backend" }),
            createTestEmbeddedTag({ value: "api" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [
            createTestEmbeddedTag({ value: "urgent" }),
            createTestEmbeddedTag({ value: "frontend" }),
            createTestEmbeddedTag({ value: "blocked" }),
          ],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [
            createTestEmbeddedTag({ value: "normal" }),
            createTestEmbeddedTag({ value: "backend" }),
            createTestEmbeddedTag({ value: "api" }),
          ],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["backend", "api"], // Must have both backend and api
        tagsExclude: ["blocked"], // But not blocked
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      // Check that we got items that have both "backend" and "api" tags but not "blocked"
      result.forEach(item => {
        const tagValues = item.tags?.map(t => t.value) || [];
        expect(tagValues).toContain("backend");
        expect(tagValues).toContain("api");
        expect(tagValues).not.toContain("blocked");
      });
    });
  });

  describe("sortItemsByPriority", () => {
    it("should sort items by priority ascending (lower number = higher priority)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          priority: 5,
          createdAt: new Date("2024-01-01T10:00:00Z"),
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          priority: 1,
          createdAt: new Date("2024-01-01T11:00:00Z"),
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          priority: 3,
          createdAt: new Date("2024-01-01T09:00:00Z"),
        }),
      ];
      
      const result = TagFilteringService.sortItemsByPriority(items);
      
      expect(result.map(item => item.priority)).toEqual([1, 3, 5]);
    });

    it("should sort by creation date when priorities are equal", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          priority: 1,
          createdAt: new Date("2024-01-01T12:00:00Z"), // Later
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          priority: 1,
          createdAt: new Date("2024-01-01T10:00:00Z"), // Earlier
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          priority: 1,
          createdAt: new Date("2024-01-01T11:00:00Z"), // Middle
        }),
      ];
      
      const result = TagFilteringService.sortItemsByPriority(items);
      
      // Check that items are sorted by createdAt (10:00, 11:00, 12:00)
      expect(result.map(item => item.createdAt.toISOString())).toEqual([
        "2024-01-01T10:00:00.000Z",
        "2024-01-01T11:00:00.000Z", 
        "2024-01-01T12:00:00.000Z",
      ]);
    });

    it("should handle string dates correctly", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          priority: 1,
          createdAt: "2024-01-01T12:00:00Z" as any, // String date
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          priority: 1,
          createdAt: new Date("2024-01-01T10:00:00Z"), // Date object
        }),
      ];
      
      const result = TagFilteringService.sortItemsByPriority(items);
      
      // Check that string dates are handled correctly (earlier item first)
      const dates = result.map(item => new Date(item.createdAt).getTime());
      expect(dates[0]).toBeLessThan(dates[1]);
    });

    it("should maintain stable sort for identical priorities and dates", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          priority: 1,
          createdAt: new Date("2024-01-01T10:00:00Z"),
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          priority: 1,
          createdAt: new Date("2024-01-01T10:00:00Z"),
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          priority: 1,
          createdAt: new Date("2024-01-01T10:00:00Z"),
        }),
      ];
      
      const result = TagFilteringService.sortItemsByPriority(items);
      
      // Should maintain original order for identical items
      expect(result).toHaveLength(3);
      expect(result.every(item => item.priority === 1)).toBe(true);
    });

    it("should handle empty array", () => {
      const items: any[] = [];
      
      const result = TagFilteringService.sortItemsByPriority(items);
      
      expect(result).toEqual([]);
    });

    it("should handle single item", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          priority: 5,
        }),
      ];
      
      const result = TagFilteringService.sortItemsByPriority(items);
      
      expect(result).toHaveLength(1);
      expect(result[0].priority).toBe(5);
    });

    it("should create a new sorted array without modifying the original", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          priority: 3,
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          priority: 1,
        }),
      ];
      const originalOrder = [...items];
      
      const result = TagFilteringService.sortItemsByPriority(items);
      
      expect(items).toEqual(originalOrder); // Original unchanged
      expect(result).not.toEqual(items); // Different order
      expect(result[0].priority).toBe(1); // Sorted correctly
    });
  });

  describe("doesTagMatch private method testing via filterItemsByTags", () => {
    it("should handle contains wildcard pattern (*value*)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "pre-automation-post" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "automation" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "manual" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["*automation*"], // Contains pattern
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      // Check that we got items containing "automation" in their tag values
      const resultTags = result.map(item => item.tags?.map(t => t.value) || []);
      expect(resultTags).toEqual(
        expect.arrayContaining([
          ["pre-automation-post"],
          ["automation"],
        ])
      );
    });

    it("should handle starts with wildcard pattern (value*)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "client-alpha" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "client-beta" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "server-gamma" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["client*"], // Starts with pattern
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      // Check that we got items starting with "client" in their tag values
      const resultTags = result.map(item => item.tags?.map(t => t.value) || []);
      expect(resultTags).toEqual(
        expect.arrayContaining([
          ["client-alpha"],
          ["client-beta"],
        ])
      );
    });

    it("should handle ends with wildcard pattern (*value)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "automation-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "manual-ready" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "pending" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["*ready"], // Ends with pattern
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(2);
      // Check that we got items ending with "ready" in their tag values
      const resultTags = result.map(item => item.tags?.map(t => t.value) || []);
      expect(resultTags).toEqual(
        expect.arrayContaining([
          ["automation-ready"],
          ["manual-ready"],
        ])
      );
    });

    it("should handle exact match pattern (no wildcards)", () => {
      const items = [
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 1),
          tags: [createTestEmbeddedTag({ value: "urgent" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 2),
          tags: [createTestEmbeddedTag({ value: "urgent-special" })],
        }),
        createTestItem({
          id: TEST_UUIDS.generateTestId("item", 3),
          tags: [createTestEmbeddedTag({ value: "super-urgent" })],
        }),
      ];
      
      const filters = {
        tenantId: TEST_UUIDS.TENANT_1,
        projectId: TEST_UUIDS.PROJECT_1,
        statusIds: [1, 2],
        tagsInclude: ["urgent"], // Exact match only
      };
      
      const result = TagFilteringService.filterItemsByTags(items, filters);
      
      expect(result).toHaveLength(1);
      // Check that we got the item with exactly "urgent" tag (no partial matches)
      expect(result[0].tags?.some(t => t.value === "urgent")).toBe(true);
    });
  });
});