// import log from "encore.dev/log";
import { getAuthDataOrThrow, getOffset } from "@/libraries/utils/utils";
import { prisma } from "@/services/db/connection";
import {
  RoleCreateManyInput,
  RoleOrderByWithRelationInput,
  RolePermissionsCreateManyInput,
  RolePermissionsWhereInput,
  RoleSelect,
  RoleUpdateInput,
  RoleWhereInput,
  RoleWhereUniqueInput,
  UserTenantRoleCreateManyInput,
  UserTenantRoleWhereInput,
} from "@/services/db/client/models";
import { permissionsSelect } from "@/services/permissions/backend/constants/permission.constants";
import { flattenPermissions } from "@/services/permissions/backend/utils/permission.utils";
import { CreateRoleDto } from "@/services/permissions/backend/dto/create-role.dto";
import { UpdateRoleDto } from "@/services/permissions/backend/dto/update-role.dto";
import { ListRolesDto } from "@/services/permissions/backend/dto/list-roles.dto";
import { RoleResponseDto } from "@/services/permissions/backend/dto/role-response.dto";
import type { RoleService } from "@/services/permissions/backend/types/role.interfaces";
import { APIError } from "encore.dev/api";

const notDeleted = {
  deletedAt: null,
};

const roleSelect: RoleSelect = {
  id: true,
  tenantId: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  permissions: permissionsSelect,
};

function whereTenantId(tenantId: string) {
  return { OR: [{ tenantId }, { tenantId: null }] };
}

export const roleService: RoleService<RoleResponseDto> = {
  /**
   * There are two ways to use this method:
   * 1. List all roles for a tenant.
   * 2. List all roles for a specific API key or user.
   */
  findMany: async (tenantId, { page = 1, apiKeyId, userId }: ListRolesDto) => {
    const where: RoleWhereInput = {
      ...notDeleted,
      ...(apiKeyId || userId ? {} : whereTenantId(tenantId)),
    };

    if (apiKeyId) {
      where.apiKeyRoles = {
        some: {
          apiKeyId,
        },
      };
    }

    if (userId) {
      where.userRoles = {
        some: {
          userId,
        },
      };
    }

    const [data, total] = await Promise.all([
      prisma.role.findMany({
        select: roleSelect,
        where,
        orderBy: {
          name: "desc",
        } satisfies RoleOrderByWithRelationInput,
        ...getOffset(page),
      }),
      prisma.role.count({
        where,
      }),
    ]);

    const mappedData = data.map((role) => ({
      ...role,
      permissions: role.permissions ? flattenPermissions(role.permissions) : [],
    }));

    return {
      data: mappedData,
      total,
    };
  },

  findById: async (tenantId, id) => {
    const data = await prisma.role.findUnique({
      select: roleSelect,
      where: {
        ...whereTenantId(tenantId),
        id,
        ...notDeleted,
      } satisfies RoleWhereUniqueInput,
    });

    if (!data) {
      return null;
    }

    return {
      ...data,
      permissions: data.permissions ? flattenPermissions(data.permissions) : [],
    };
  },

  create: async (tenantId, roleData: CreateRoleDto) => {
    const authData = getAuthDataOrThrow();

    const role = await prisma.$transaction(async (tx) => {
      // Create the role
      const role = await tx.role.create({
        data: {
          tenantId: tenantId,
          name: roleData.name,
          createdBy: authData.userID,
        } satisfies RoleCreateManyInput,
      });

      // Add permissions if provided
      if (roleData.permissionIds && roleData.permissionIds.length > 0) {
        await tx.rolePermissions.createMany({
          data: roleData.permissionIds.map(
            (permissionId): RolePermissionsCreateManyInput => ({
              roleId: role.id,
              tenantId: tenantId,
              permissionId,
              createdBy: authData.userID,
            }),
          ),
        });
      }

      // Fetch the created role with permissions to return proper response
      const roleWithPermissions = await tx.role.findUnique({
        select: roleSelect,
        where: { id: role.id } satisfies RoleWhereUniqueInput,
      });

      return roleWithPermissions;
    });

    if (!role) {
      throw APIError.unknown("Failed to create role");
    }

    return {
      ...role,
      permissions: role.permissions ? flattenPermissions(role.permissions) : [],
    };
  },

  // To simplify the update logic, we do not allow updating the role name.
  // Instead, we only update permissions.
  update: async (tenantId, id, roleData: UpdateRoleDto) => {
    const authData = getAuthDataOrThrow();

    const role = await prisma.$transaction(async (tx) => {
      const role = await tx.role.update({
        data: {
          name: roleData.name,
          updatedBy: authData.userID,
        } satisfies RoleUpdateInput,
        where: {
          roleId: {
            tenantId,
            id,
          },
          ...notDeleted,
        } satisfies RoleWhereUniqueInput,
      });

      // Remove existing permissions
      await tx.rolePermissions.deleteMany({
        where: {
          roleId: role.id,
          tenantId,
        } satisfies RolePermissionsWhereInput,
      });

      // Add new permissions
      await tx.rolePermissions.createMany({
        data: roleData.permissionIds.map(
          (permissionId): RolePermissionsCreateManyInput => ({
            roleId: role.id,
            tenantId,
            permissionId,
            createdBy: authData.userID,
          }),
        ),
      });

      // Fetch the updated role with permissions to return proper response
      const roleWithPermissions = await tx.role.findUnique({
        select: roleSelect,
        where: { id: role.id } satisfies RoleWhereUniqueInput,
      });

      return roleWithPermissions;
    });

    if (!role) {
      return null;
    }

    return {
      ...role,
      permissions: role.permissions ? flattenPermissions(role.permissions) : [],
    };
  },

  delete: async (tenantId, id) => {
    const authData = getAuthDataOrThrow();

    const roleWhere: RoleWhereUniqueInput = {
      roleId: {
        tenantId,
        id,
      },
      ...notDeleted,
    };

    // First get the role with permissions before deleting
    const existingRole = await prisma.role.findUnique({
      select: roleSelect,
      where: roleWhere,
    });

    if (!existingRole) {
      return null;
    }

    const role = await prisma.role.update({
      where: roleWhere,
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      } satisfies RoleUpdateInput,
    });

    return {
      ...role,
      permissions: existingRole.permissions
        ? flattenPermissions(existingRole.permissions)
        : [],
    };
  },

  grant: async (tenantId, userId, roleIds) => {
    const authData = getAuthDataOrThrow();

    const { count } = await prisma.userTenantRole.createMany({
      data: roleIds.map(
        (roleId): UserTenantRoleCreateManyInput => ({
          tenantId,
          userId,
          roleId,
          createdBy: authData.userID,
        }),
      ),
    });

    return count === roleIds.length;
  },

  revoke: async (tenantId, userId, roleIds) => {
    const { count } = await prisma.userTenantRole.deleteMany({
      where: {
        tenantId,
        userId,
        roleId: {
          in: roleIds,
        },
      } satisfies UserTenantRoleWhereInput,
    });

    return count === roleIds.length;
  },
};
