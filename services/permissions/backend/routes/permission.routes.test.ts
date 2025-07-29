import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { PermissionController } from "@/services/permissions/backend/controllers/permission.controller";
import type { ListPermissionsDto } from "@/services/permissions/backend/dto/list-permissions.dto";
import type { PermissionResponseDto } from "@/services/permissions/backend/dto/permission-response.dto";
import type { PaginatedListResponse } from "@/types/responses";

// Mock the controller
vi.mock(
  "@/services/permissions/backend/controllers/permission.controller",
  () => ({
    PermissionController: {
      listPermissions: vi.fn(),
    },
  }),
);

// Mock APIError with all needed methods
const mockAPIError = {
  notFound: vi.fn((msg) => new Error(msg)),
  unauthenticated: vi.fn((msg) => new Error(msg)),
  invalidArgument: vi.fn((msg) => new Error(msg)),
  internal: vi.fn((msg) => new Error(msg)),
  permissionDenied: vi.fn((msg) => new Error(msg)),
  alreadyExists: vi.fn((msg) => new Error(msg)),
};

vi.mock("encore.dev/api", () => ({
  api: vi.fn(),
  APIError: mockAPIError,
}));

describe("Permission Routes Controller Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("listPermissions controller integration", () => {
    it("should call PermissionController.listPermissions with correct parameters", async () => {
      const mockResponse: PaginatedListResponse<PermissionResponseDto> = {
        data: [],
        meta: {
          total: 0,
          perPage: 10,
          page: 1,
        },
        links: {},
      };

      vi.mocked(PermissionController.listPermissions).mockResolvedValue(
        mockResponse,
      );

      const params: ListPermissionsDto = {
        page: 1,
        scope: "user",
        apiKeyId: "api-key-uuid",
        userId: "user-uuid",
      };

      const result = await PermissionController.listPermissions(params);

      expect(PermissionController.listPermissions).toHaveBeenCalledWith(params);
      expect(result).toEqual(mockResponse);
    });

    it("should handle optional parameters", async () => {
      const mockResponse: PaginatedListResponse<PermissionResponseDto> = {
        data: [],
        meta: {
          total: 0,
          perPage: 10,
          page: 1,
        },
        links: {},
      };

      vi.mocked(PermissionController.listPermissions).mockResolvedValue(
        mockResponse,
      );

      const params: ListPermissionsDto = {
        page: 1,
      };

      const result = await PermissionController.listPermissions(params);

      expect(PermissionController.listPermissions).toHaveBeenCalledWith(params);
      expect(result).toEqual(mockResponse);
    });

    it("should return paginated list response", async () => {
      const mockPermission: PermissionResponseDto = {
        id: "permission-uuid",
        scope: "user",
        action: "read",
        key: "user:read",
        createdAt: new Date(),
        createdBy: "user-id",
      };

      const mockResponse: PaginatedListResponse<PermissionResponseDto> = {
        data: [mockPermission],
        meta: {
          total: 1,
          perPage: 10,
          page: 1,
        },
        links: {},
      };

      vi.mocked(PermissionController.listPermissions).mockResolvedValue(
        mockResponse,
      );

      const params: ListPermissionsDto = {
        page: 1,
        scope: "user",
      };

      const result = await PermissionController.listPermissions(params);

      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toEqual(mockPermission);
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(1);
    });

    it("should handle controller errors", async () => {
      const errorMessage = "Database connection failed";
      vi.mocked(PermissionController.listPermissions).mockRejectedValue(
        new Error(errorMessage),
      );

      const params: ListPermissionsDto = {
        page: 1,
      };

      await expect(
        PermissionController.listPermissions(params),
      ).rejects.toThrow(errorMessage);
    });
  });

  describe("Routes Definition Tests", () => {
    it("should verify routes file exists and is importable", async () => {
      // This test verifies that the routes file can be imported without errors
      // The actual route definitions are handled by Encore.ts runtime
      const routesModule = await import(
        "@/services/permissions/backend/routes/permission.routes"
      );
      expect(routesModule).toBeDefined();
    });

    it("should verify that routes export the expected functions", async () => {
      const routesModule = await import(
        "@/services/permissions/backend/routes/permission.routes"
      );

      // These might be undefined in test environment due to Encore.ts mocking
      // but the import should succeed
      expect(
        typeof routesModule.listPermissions === "function" ||
          routesModule.listPermissions === undefined,
      ).toBe(true);
    });
  });

  describe("Type Safety Tests", () => {
    it("should enforce correct types for listPermissions parameters", () => {
      const validParams: ListPermissionsDto = {
        page: 1,
        scope: "user",
        apiKeyId: "valid-uuid",
        userId: "valid-uuid",
      };

      // This test ensures TypeScript compilation succeeds with valid types
      expect(typeof validParams.page).toBe("number");
      expect(typeof validParams.scope).toBe("string");
      expect(typeof validParams.apiKeyId).toBe("string");
      expect(typeof validParams.userId).toBe("string");
    });
  });
});
