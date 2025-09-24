import { describe, it, expect } from "vitest";
import { flattenRolePermissions } from "@/role/role.utils";

describe("Permissions/role/utils", () => {
  describe("flattenRolePermissions", () => {
    it("should flatten roles correctly with nested permissions", () => {
      const mockDate = new Date("2025-01-01T00:00:00Z");

      const roles = [
        {
          role: {
            id: "550e8400-e29b-41d4-a716-446655440001",
            name: "Admin",
            organizationId: "550e8400-e29b-41d4-a716-446655440010",
            permissions: [
              {
                permission: {
                  id: "550e8400-e29b-41d4-a716-446655440101",
                  scope: "organization",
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
            organizationId: "550e8400-e29b-41d4-a716-446655440020",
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
          organizationId: "550e8400-e29b-41d4-a716-446655440010",
          permissions: [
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
              createdBy: "550e8400-e29b-41d4-a716-446655440201",
              key: "project:write",
            },
          ],
        },
        {
          id: "550e8400-e29b-41d4-a716-446655440002",
          name: "User",
          organizationId: "550e8400-e29b-41d4-a716-446655440020",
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
            organizationId: "550e8400-e29b-41d4-a716-446655440030",
            permissions: [],
          },
        },
      ];

      const result = flattenRolePermissions(roles);

      expect(result).toEqual([
        {
          id: "550e8400-e29b-41d4-a716-446655440003",
          name: "Empty Role",
          organizationId: "550e8400-e29b-41d4-a716-446655440030",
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
            organizationId: "550e8400-e29b-41d4-a716-446655440040",
            permissions: [
              {
                id: "550e8400-e29b-41d4-a716-446655440104",
                scope: "organization",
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
          organizationId: "550e8400-e29b-41d4-a716-446655440040",
          permissions: [
            {
              id: "550e8400-e29b-41d4-a716-446655440104",
              scope: "organization",
              action: "read",
              createdAt: mockDate,
              createdBy: "550e8400-e29b-41d4-a716-446655440203",
              key: "organization:read",
            },
          ],
        },
      ]);
    });

    it("should handle roles without organizationId", () => {
      const mockDate = new Date("2025-01-01T00:00:00Z");

      const roles = [
        {
          role: {
            id: "550e8400-e29b-41d4-a716-446655440005",
            name: "Global Role",
            organizationId: null,
            permissions: [
              {
                permission: {
                  id: "550e8400-e29b-41d4-a716-446655440105",
                  scope: "organization",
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
          organizationId: null,
          permissions: [
            {
              id: "550e8400-e29b-41d4-a716-446655440105",
              scope: "organization",
              action: "read",
              createdAt: mockDate,
              createdBy: "550e8400-e29b-41d4-a716-446655440204",
              key: "organization:read",
            },
          ],
        },
      ]);
    });
  });
});
