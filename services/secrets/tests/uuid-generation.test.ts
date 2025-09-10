import { describe, it, expect } from "vitest";
import { IdGenerator } from "../utils/id-generator.utils";

describe("UUID v7 Generation", () => {
  it("should generate valid UUID v7 format", () => {
    const environmentId = IdGenerator.generateEnvironmentId();
    const workItemId = IdGenerator.generateWorkItemId();
    const organizationId = IdGenerator.generateOrganizationId();

    // UUID v7 format: 8-4-4-4-12 characters
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    expect(environmentId).toMatch(uuidRegex);
    expect(workItemId).toMatch(uuidRegex);
    expect(organizationId).toMatch(uuidRegex);

    // Verify version 7 (starts with 7 in the version field)
    expect(environmentId.split("-")[2]).toMatch(/^7/);
    expect(workItemId.split("-")[2]).toMatch(/^7/);
    expect(organizationId.split("-")[2]).toMatch(/^7/);
  });

  it("should generate unique IDs", () => {
    const ids = new Set();

    // Generate 1000 IDs and ensure they're all unique
    for (let i = 0; i < 1000; i++) {
      const id = IdGenerator.generateId();
      expect(ids.has(id)).toBe(false);
      ids.add(id);
    }

    expect(ids.size).toBe(1000);
  });

  it("should generate lexicographically sortable IDs over time", async () => {
    const id1 = IdGenerator.generateId();

    // Wait a tiny bit to ensure timestamp difference
    await new Promise((resolve) => setTimeout(resolve, 1));

    const id2 = IdGenerator.generateId();

    // UUID v7 should be sortable lexicographically due to timestamp prefix
    expect(id1 < id2).toBe(true);
  });

  it("should have consistent format across different entity types", () => {
    const environmentId = IdGenerator.generateEnvironmentId();
    const workItemId = IdGenerator.generateWorkItemId();
    const organizationId = IdGenerator.generateOrganizationId();

    // All should have the same UUID format
    expect(environmentId.length).toBe(36);
    expect(workItemId.length).toBe(36);
    expect(organizationId.length).toBe(36);

    // All should have dashes in the right places
    expect(environmentId.charAt(8)).toBe("-");
    expect(environmentId.charAt(13)).toBe("-");
    expect(environmentId.charAt(18)).toBe("-");
    expect(environmentId.charAt(23)).toBe("-");
  });
});
