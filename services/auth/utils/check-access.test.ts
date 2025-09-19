import { describe, it, expect, vi, beforeEach } from "vitest";
import { authData } from "!tests/mocks/authData";
import { APIError } from "encore.dev/api";

describe("auth/utils/check-access", () => {
  describe("getAuthDataOrThrow", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should return auth data when available", async () => {
      const mockAuthData = authData;

      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(mockAuthData);

      const { getAuthDataOrThrow } = await import("./check-access");
      const result = getAuthDataOrThrow();

      expect(result).toEqual(mockAuthData);
    });

    it("should throw error when auth data is not available", async () => {
      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(null);

      const { getAuthDataOrThrow } = await import("./check-access");

      expect(() => getAuthDataOrThrow()).toThrow("Authentication required");
    });
  });

  describe("checkOrganizationAccess", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should pass when organizationId matches auth data", async () => {
      const mockAuthData = { ...authData, organizationId: "organization-123" };

      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(mockAuthData);

      const { checkOrganizationAccess } = await import("./check-access");

      expect(() => checkOrganizationAccess("organization-123")).not.toThrow();
    });

    it("should throw permission denied when organizationId does not match", async () => {
      const mockAuthData = { ...authData, organizationId: "organization-123" };

      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(mockAuthData);

      const { checkOrganizationAccess } = await import("./check-access");

      expect(() => checkOrganizationAccess("different-organization")).toThrow(
        APIError.permissionDenied(
          "You are not allowed to access this organization",
        ),
      );
    });
  });

  describe("checkProjectAccess", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should pass when projectId is in auth data projectIds", async () => {
      const mockAuthData = {
        ...authData,
        projectIds: ["project-1", "project-2"],
      };

      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(mockAuthData);

      const { checkProjectAccess } = await import("./check-access");

      expect(() => checkProjectAccess("project-1")).not.toThrow();
    });

    it("should throw permission denied when projectId is not in auth data", async () => {
      const mockAuthData = {
        ...authData,
        projectIds: ["project-1", "project-2"],
      };

      const { getAuthData } = await import("~encore/auth");
      vi.mocked(getAuthData).mockReturnValue(mockAuthData);

      const { checkProjectAccess } = await import("./check-access");

      expect(() => checkProjectAccess("project-3")).toThrow(
        APIError.permissionDenied("You are not allowed to access this project"),
      );
    });
  });
});
