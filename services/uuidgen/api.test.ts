import { describe, it, expect } from "vitest";
import { next } from "./api";

describe("UUID Generator Service", () => {
  it("should generate 1 UUID when count is not provided", async () => {
    const result = await next({});

    expect(result.uuids).toHaveLength(1);
    expect(result.uuids[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("should generate specified number of UUIDs when count is provided", async () => {
    const result = await next({ count: 5 });

    expect(result.uuids).toHaveLength(5);

    // Check each UUID is valid UUID v7 format
    result.uuids.forEach((uuid) => {
      expect(uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      // Verify version 7 (starts with 7 in the version field)
      expect(uuid.split("-")[2]).toMatch(/^7/);
    });
  });

  it("should generate unique UUIDs", async () => {
    const result = await next({ count: 10 });

    expect(result.uuids).toHaveLength(10);

    // Ensure all UUIDs are unique
    const uniqueUuids = new Set(result.uuids);
    expect(uniqueUuids.size).toBe(10);
  });

  it("should throw error when count is less than 1", async () => {
    await expect(next({ count: 0 })).rejects.toThrow(
      "Count must be between 1 and 10",
    );
  });

  it("should throw error when count is greater than 10", async () => {
    await expect(next({ count: 11 })).rejects.toThrow(
      "Count must be between 1 and 10",
    );
  });

  it("should accept count at boundaries (1 and 10)", async () => {
    // Test count = 1
    const result1 = await next({ count: 1 });
    expect(result1.uuids).toHaveLength(1);

    // Test count = 10
    const result10 = await next({ count: 10 });
    expect(result10.uuids).toHaveLength(10);
  });

  it("should generate lexicographically sortable UUIDs", async () => {
    const result = await next({ count: 3 });

    // UUID v7 should be sortable lexicographically due to timestamp prefix
    const sortedUuids = [...result.uuids].sort();
    expect(result.uuids).toEqual(sortedUuids);
  });
});
