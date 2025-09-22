// import log from "encore.dev/log";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import { prisma } from "@/db/connection";
import {
  RoleCreateManyInput,
  RoleOrderByWithRelationInput,
  RolePermissionsCreateManyInput,
  RolePermissionsWhereInput,
  RoleSelect,
  RoleUpdateInput,
  RoleWhereInput,
  RoleWhereUniqueInput,
  UserOrganizationRoleCreateManyInput,
  UserOrganizationRoleWhereInput,
} from "@/db/client/models";
import { permissionsSelect } from "@/permission/permission.constants";
import { flattenPermissions } from "@/permission/permission.utils";
import { CreateRoleDto } from "@/role/dto/create-role.dto";
import { UpdateRoleDto } from "@/role/dto/update-role.dto";
import { ListRolesDto } from "@/role/dto/list-roles.dto";
import { RoleResponseDto } from "@/role/dto/role-response.dto";
import type { RoleService } from "@/role/role.interfaces";
import { APIError } from "encore.dev/api";

const notDeleted = {
  deletedAt: null,
};

const roleSelect: RoleSelect = {
  id: true,
  organizationId: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  permissions: permissionsSelect,
};

function whereOrganizationId(organizationId: string) {
  return { OR: [{ organizationId }, { organizationId: null }] };
}

export const roleService: RoleService<RoleResponseDto> = {
  /**
   * There are two ways to use this method:
   * 1. List all roles for a organization.
   * 2. List all roles for a specific API key or user.
   */
  findMany: async (
    organizationId,
    { page = 1, apiKeyId, userId }: ListRolesDto,
  ) => {
    const where: RoleWhereInput = {
      ...notDeleted,
      ...(apiKeyId || userId ? {} : whereOrganizationId(organizationId)),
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

  findById: async (organizationId, id) => {
    const data = await prisma.role.findUnique({
      select: roleSelect,
      where: {
        ...whereOrganizationId(organizationId),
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

  create: async (organizationId, roleData: CreateRoleDto) => {
    const authData = getAuthDataOrThrow();

    const role = await prisma.$transaction(async (tx) => {
      // Create the role
      const role = await tx.role.create({
        data: {
          organizationId: organizationId,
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
              organizationId: organizationId,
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
  update: async (organizationId, id, roleData: UpdateRoleDto) => {
    const authData = getAuthDataOrThrow();

    const role = await prisma.$transaction(async (tx) => {
      const role = await tx.role.update({
        data: {
          name: roleData.name,
          updatedBy: authData.userID,
        } satisfies RoleUpdateInput,
        where: {
          roleId: {
            organizationId,
            id,
          },
          ...notDeleted,
        } satisfies RoleWhereUniqueInput,
      });

      // Remove existing permissions
      await tx.rolePermissions.deleteMany({
        where: {
          roleId: role.id,
          organizationId,
        } satisfies RolePermissionsWhereInput,
      });

      // Add new permissions
      await tx.rolePermissions.createMany({
        data: roleData.permissionIds.map(
          (permissionId): RolePermissionsCreateManyInput => ({
            roleId: role.id,
            organizationId,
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

  delete: async (organizationId, id) => {
    const authData = getAuthDataOrThrow();

    const roleWhere: RoleWhereUniqueInput = {
      roleId: {
        organizationId,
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

  grant: async (organizationId, userId, roleIds) => {
    const authData = getAuthDataOrThrow();

    const { count } = await prisma.userOrganizationRole.createMany({
      data: roleIds.map(
        (roleId): UserOrganizationRoleCreateManyInput => ({
          organizationId,
          userId,
          roleId,
          createdBy: authData.userID,
        }),
      ),
    });

    return count === roleIds.length;
  },

  revoke: async (organizationId, userId, roleIds) => {
    const { count } = await prisma.userOrganizationRole.deleteMany({
      where: {
        organizationId,
        userId,
        roleId: {
          in: roleIds,
        },
      } satisfies UserOrganizationRoleWhereInput,
    });

    return count === roleIds.length;
  },
};
