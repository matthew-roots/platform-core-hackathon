import { describe, it, expect } from "vitest";
import {
  combinePermissions,
  flattenPermissions,
  toPermissionKey,
} from "@/permission/permission.utils";

describe("Permissions/permission/utils", () => {
  describe("toPermissionKey", () => {
    it("should create permission key from scope and action", () => {
      const permission = {
        scope: "organization" as const,
        action: "read",
      };

      const result = toPermissionKey(permission);

      expect(result).toBe("organization:read");
    });

    it("should handle different scopes and actions", () => {
      const permission = {
        scope: "project" as const,
        action: "write",
      };

      const result = toPermissionKey(permission);

      expect(result).toBe("project:write");
    });

    it("should work with partial permissions", () => {
      const permission = {
        scope: "user" as const,
        action: "delete",
      };

      const result = toPermissionKey(permission);

      expect(result).toBe("user:delete");
    });
  });

  describe("combinePermissions", () => {
    it("should combine permissions when roles are empty", () => {
      const permissions = [
        { scope: "organization" as const, action: "read" },
        { scope: "project" as const, action: "write" },
      ];
      const roles: { permissions?: any[] }[] = [];

      const result = combinePermissions(permissions, roles);

      expect(result).toEqual(["organization:read", "project:write"]);
    });

    it("should combine permissions when permissions are empty", () => {
      const permissions: any[] = [];
      const roles = [
        {
          permissions: [
            { scope: "user" as const, action: "read" },
            { scope: "organization" as const, action: "write" },
          ],
        },
      ];

      const result = combinePermissions(permissions, roles);

      expect(result).toEqual(["user:read", "organization:write"]);
    });

    it("should combine permissions from both permissions and roles", () => {
      const permissions = [{ scope: "organization" as const, action: "read" }];
      const roles = [
        {
          permissions: [
            { scope: "project" as const, action: "write" },
            { scope: "user" as const, action: "delete" },
          ],
        },
      ];

      const result = combinePermissions(permissions, roles);

      expect(result).toEqual([
        "organization:read",
        "project:write",
        "user:delete",
      ]);
    });

    it("should deduplicate permissions", () => {
      const permissions = [{ scope: "organization" as const, action: "read" }];
      const roles = [
        {
          permissions: [
            { scope: "organization" as const, action: "read" }, // duplicate
            { scope: "project" as const, action: "write" },
          ],
        },
      ];

      const result = combinePermissions(permissions, roles);

      expect(result).toEqual(["organization:read", "project:write"]);
    });

    it("should handle empty permissions and roles", () => {
      const permissions: any[] = [];
      const roles: { permissions?: any[] }[] = [];

      const result = combinePermissions(permissions, roles);

      expect(result).toEqual([]);
    });

    it("should handle roles without permissions", () => {
      const permissions = [{ scope: "organization" as const, action: "read" }];
      const roles = [
        {}, // role without permissions
        { permissions: undefined }, // role with undefined permissions
        {
          permissions: [{ scope: "project" as const, action: "write" }],
        },
      ];

      const result = combinePermissions(permissions, roles);

      expect(result).toEqual(["organization:read", "project:write"]);
    });

    it("should handle multiple roles with permissions", () => {
      const permissions: any[] = [];
      const roles = [
        {
          permissions: [{ scope: "organization" as const, action: "read" }],
        },
        {
          permissions: [
            { scope: "project" as const, action: "write" },
            { scope: "user" as const, action: "delete" },
          ],
        },
      ];

      const result = combinePermissions(permissions, roles);

      expect(result).toEqual([
        "organization:read",
        "project:write",
        "user:delete",
      ]);
    });
  });

  describe("flattenPermissions", () => {
    const mockDate = new Date("2025-01-01T00:00:00Z");
    const mockPermissionData = {
      id: "550e8400-e29b-41d4-a716-446655440101",
      scope: "organization",
      action: "read",
      createdAt: mockDate,
      createdBy: "550e8400-e29b-41d4-a716-446655440201",
    };

    it("should flatten direct permissions without nesting", () => {
      const permissions = [mockPermissionData];

      const result = flattenPermissions(permissions);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
        },
      ]);
    });

    it("should flatten nested permissions", () => {
      const permissions = [
        {
          permission: mockPermissionData,
        },
      ];

      const result = flattenPermissions(permissions);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
        },
      ]);
    });

    it("should add organizationId when provided", () => {
      const permissions = [mockPermissionData];
      const organizationId = "550e8400-e29b-41d4-a716-446655440010";

      const result = flattenPermissions(permissions, undefined, organizationId);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
          organizationId: "550e8400-e29b-41d4-a716-446655440010",
        },
      ]);
    });

    it("should handle relationField with apiKeyPermissions", () => {
      const permissions = [
        {
          ...mockPermissionData,
          apiKeyPermissions: [
            { organizationId: "550e8400-e29b-41d4-a716-446655440011" },
            { organizationId: "550e8400-e29b-41d4-a716-446655440012" },
          ],
        },
      ];

      const result = flattenPermissions(permissions, "apiKeyPermissions");

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
          organizationId: "550e8400-e29b-41d4-a716-446655440011",
        },
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
          organizationId: "550e8400-e29b-41d4-a716-446655440012",
        },
      ]);
    });

    it("should handle relationField with userPermissions", () => {
      const permissions = [
        {
          ...mockPermissionData,
          userPermissions: [
            { organizationId: "550e8400-e29b-41d4-a716-446655440013" },
            { organizationId: "550e8400-e29b-41d4-a716-446655440014" },
          ],
        },
      ];

      const result = flattenPermissions(permissions, "userPermissions");

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
          organizationId: "550e8400-e29b-41d4-a716-446655440013",
        },
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
          organizationId: "550e8400-e29b-41d4-a716-446655440014",
        },
      ]);
    });

    it("should handle multiple permissions with mixed nesting", () => {
      const permissions = [
        mockPermissionData,
        {
          permission: {
            id: "550e8400-e29b-41d4-a716-446655440102",
            scope: "project",
            action: "write",
            createdAt: mockDate,
            createdBy: "550e8400-e29b-41d4-a716-446655440202",
          },
        },
      ];

      const result = flattenPermissions(permissions);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
        },
        {
          id: "550e8400-e29b-41d4-a716-446655440102",
          scope: "project",
          action: "write",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440202",
          key: "project:write",
        },
      ]);
    });

    it("should handle empty permissions array", () => {
      const permissions: any[] = [];

      const result = flattenPermissions(permissions);

      expect(result).toEqual([]);
    });

    it("should handle permissions with relationField but no relation data", () => {
      const permissions = [
        {
          ...mockPermissionData,
          apiKeyPermissions: [],
        },
      ];

      const result = flattenPermissions(permissions, "apiKeyPermissions");

      expect(result).toEqual([]);
    });

    it("should handle nested permissions with relationField", () => {
      const permissions = [
        {
          permission: {
            ...mockPermissionData,
            userPermissions: [
              { organizationId: "550e8400-e29b-41d4-a716-446655440015" },
            ],
          },
        },
      ];

      const result = flattenPermissions(permissions, "userPermissions");

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
          organizationId: "550e8400-e29b-41d4-a716-446655440015",
        },
      ]);
    });

    it("should prioritize relationField organizationId over parameter organizationId", () => {
      const permissions = [
        {
          ...mockPermissionData,
          apiKeyPermissions: [
            { organizationId: "550e8400-e29b-41d4-a716-446655440016" },
          ],
        },
      ];

      const result = flattenPermissions(
        permissions,
        "apiKeyPermissions",
        "550e8400-e29b-41d4-a716-446655440017",
      );

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440101",
          scope: "organization",
          action: "read",
          createdAt: mockDate,
          createdBy: "550e8400-e29b-41d4-a716-446655440201",
          key: "organization:read",
          organizationId: "550e8400-e29b-41d4-a716-446655440016",
        },
      ]);
    });
  });
});
