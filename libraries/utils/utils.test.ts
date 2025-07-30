import { describe, it, expect } from "vitest";
import {
  omitMetadata,
  getOffset,
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "./utils";

describe("_shared/utils", () => {
  describe("omitMetadata", () => {
    it("should remove metadata fields from object", () => {
      const input = {
        id: "123",
        name: "Test",
        createdAt: new Date(),
        createdBy: "user-id",
        updatedAt: new Date(),
        updatedBy: "user-id",
        deletedAt: null,
        deletedBy: null,
      };

      const result = omitMetadata(input);

      expect(result).toEqual({
        id: "123",
        name: "Test",
      });

      expect(result).not.toHaveProperty("createdAt");
      expect(result).not.toHaveProperty("createdBy");
      expect(result).not.toHaveProperty("updatedAt");
      expect(result).not.toHaveProperty("updatedBy");
      expect(result).not.toHaveProperty("deletedAt");
      expect(result).not.toHaveProperty("deletedBy");
    });

    it("should handle objects without metadata fields", () => {
      const input = {
        id: "123",
        name: "Test",
        email: "test@example.com",
      };

      const result = omitMetadata(input);

      expect(result).toEqual(input);
    });
  });

  describe("getOffset", () => {
    it("should calculate correct offset for pagination", () => {
      // Page 1
      expect(getOffset(1, 10)).toEqual({
        take: 10,
        skip: 0,
      });

      // Page 2
      expect(getOffset(2, 10)).toEqual({
        take: 10,
        skip: 10,
      });

      // Page 3 with custom page size
      expect(getOffset(3, 20)).toEqual({
        take: 20,
        skip: 40,
      });
    });

    it("should use default page size when not provided", () => {
      const result = getOffset(2);

      expect(result.take).toBe(10); // Default PER_PAGE
      expect(result.skip).toBe(10);
    });
  });

  describe("singleResponse", () => {
    it("should return data wrapped in SingleResponse format", () => {
      const data = { id: "123", name: "Test" };

      const result = singleResponse({ data });

      expect(result).toEqual({ data });
    });
  });

  describe("paginatedResponse", () => {
    it("should return data with pagination metadata", () => {
      const data = [{ id: "1" }, { id: "2" }];
      const total = 25;
      const page = 2;

      const result = paginatedResponse({ data, total, page });

      expect(result).toEqual({
        data,
        meta: {
          total: 25,
          perPage: 10, // PER_PAGE constant
          page: 2,
        },
        links: {},
      });
    });

    it("should handle first page correctly", () => {
      const data = [{ id: "1" }];
      const total = 1;
      const page = 1;

      const result = paginatedResponse({ data, total, page });

      expect(result.meta.page).toBe(1);
      expect(result.meta.total).toBe(1);
      expect(result.data).toEqual(data);
    });
  });

  describe("noContentResponse", () => {
    it("should return empty object", () => {
      const result = noContentResponse();

      expect(result).toEqual({});
    });
  });
});
