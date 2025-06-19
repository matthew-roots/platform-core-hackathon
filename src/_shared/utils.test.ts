import { describe, it, expect, vi, beforeEach } from "vitest";
import { omitMetadata, getOffset } from "@/_shared/utils";
import { authData } from "!tests/mocks/authData";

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

  describe("getAuthDataOrThrow", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should return auth data when available", async () => {
      const mockAuthData = authData;

      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(mockAuthData);

      const { getAuthDataOrThrow } = await import("@/_shared/utils");
      const result = getAuthDataOrThrow();

      expect(result).toEqual(mockAuthData);
    });

    it("should throw error when auth data is not available", async () => {
      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(null);

      const { getAuthDataOrThrow } = await import("@/_shared/utils");

      expect(() => getAuthDataOrThrow()).toThrow("Authentication required");
    });
  });
});
