import { describe, it, expect } from "vitest";
import { flattenRolePermissions } from "@/services/permissions/backend/utils/role.utils";

describe("Permissions/role/utils", () => {
  describe("flattenRolePermissions", () => {
    it("should flatten roles correctly with nested permissions", () => {
      const mockDate = new Date("2025-01-01T00:00:00Z");

      const roles = [
        {
          role: {
            id: "550e8400-e29b-41d4-a716-446655440001",
            name: "Admin",
            tenantId: "550e8400-e29b-41d4-a716-446655440010",
            permissions: [
              {
                permission: {
                  id: "550e8400-e29b-41d4-a716-446655440101",
                  scope: "tenant",
                  action: "read",
                  createdAt: mockDate,
                  createdBy: "550e8400-e29b-41d4-a716-446655440201",
                },
              },
              {
                permission: {
                  id: "550e8400-e29b-41d4-a716-446655440102",
                  scope: "project",
                  action: "write",
                  createdAt: mockDate,
                  createdBy: "550e8400-e29b-41d4-a716-446655440201",
                },
              },
            ],
          },
        },
        {
          role: {
            id: "550e8400-e29b-41d4-a716-446655440002",
            name: "User",
            tenantId: "550e8400-e29b-41d4-a716-446655440020",
            permissions: [
              {
                permission: {
                  id: "550e8400-e29b-41d4-a716-446655440103",
                  scope: "user",
                  action: "execute",
                  createdAt: mockDate,
                  createdBy: "550e8400-e29b-41d4-a716-446655440202",
                },
              },
            ],
          },
        },
      ];

      const result = flattenRolePermissions(roles);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440001",
          name: "Admin",
          tenantId: "550e8400-e29b-41d4-a716-446655440010",
          permissions: [
            {
              id: "550e8400-e29b-41d4-a716-446655440101",
              scope: "tenant",
              action: "read",
              createdAt: mockDate,
              createdBy: "550e8400-e29b-41d4-a716-446655440201",
              key: "tenant:read",
            },
            {
              id: "550e8400-e29b-41d4-a716-446655440102",
              scope: "project",
              action: "write",
              createdAt: mockDate,
              createdBy: "550e8400-e29b-41d4-a716-446655440201",
              key: "project:write",
            },
          ],
        },
        {
          id: "550e8400-e29b-41d4-a716-446655440002",
          name: "User",
          tenantId: "550e8400-e29b-41d4-a716-446655440020",
          permissions: [
            {
              id: "550e8400-e29b-41d4-a716-446655440103",
              scope: "user",
              action: "execute",
              createdAt: mockDate,
              createdBy: "550e8400-e29b-41d4-a716-446655440202",
              key: "user:execute",
            },
          ],
        },
      ]);
    });

    it("should handle roles with empty permissions", () => {
      const roles = [
        {
          role: {
            id: "550e8400-e29b-41d4-a716-446655440003",
            name: "Empty Role",
            tenantId: "550e8400-e29b-41d4-a716-446655440030",
            permissions: [],
          },
        },
      ];

      const result = flattenRolePermissions(roles);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440003",
          name: "Empty Role",
          tenantId: "550e8400-e29b-41d4-a716-446655440030",
          permissions: [],
        },
      ]);
    });

    it("should handle direct permissions without nesting", () => {
      const mockDate = new Date("2025-01-01T00:00:00Z");

      const roles = [
        {
          role: {
            id: "550e8400-e29b-41d4-a716-446655440004",
            name: "Direct Permissions Role",
            tenantId: "550e8400-e29b-41d4-a716-446655440040",
            permissions: [
              {
                id: "550e8400-e29b-41d4-a716-446655440104",
                scope: "tenant",
                action: "read",
                createdAt: mockDate,
                createdBy: "550e8400-e29b-41d4-a716-446655440203",
              },
            ],
          },
        },
      ];

      const result = flattenRolePermissions(roles);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440004",
          name: "Direct Permissions Role",
          tenantId: "550e8400-e29b-41d4-a716-446655440040",
          permissions: [
            {
              id: "550e8400-e29b-41d4-a716-446655440104",
              scope: "tenant",
              action: "read",
              createdAt: mockDate,
              createdBy: "550e8400-e29b-41d4-a716-446655440203",
              key: "tenant:read",
            },
          ],
        },
      ]);
    });

    it("should handle roles without tenantId", () => {
      const mockDate = new Date("2025-01-01T00:00:00Z");

      const roles = [
        {
          role: {
            id: "550e8400-e29b-41d4-a716-446655440005",
            name: "Global Role",
            tenantId: null,
            permissions: [
              {
                permission: {
                  id: "550e8400-e29b-41d4-a716-446655440105",
                  scope: "tenant",
                  action: "read",
                  createdAt: mockDate,
                  createdBy: "550e8400-e29b-41d4-a716-446655440204",
                },
              },
            ],
          },
        },
      ];

      const result = flattenRolePermissions(roles);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440005",
          name: "Global Role",
          tenantId: null,
          permissions: [
            {
              id: "550e8400-e29b-41d4-a716-446655440105",
              scope: "tenant",
              action: "read",
              createdAt: mockDate,
              createdBy: "550e8400-e29b-41d4-a716-446655440204",
              key: "tenant:read",
            },
          ],
        },
      ]);
    });
  });
});
