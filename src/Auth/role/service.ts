import log from "encore.dev/log";
import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { tenantId } from "@/_shared/base-models";
import { prisma } from "@/Auth/database";
import { Role } from "@/Auth/models";
import { permissionsSelect } from "@/Auth/permission/constants";
import { flattenPermissions } from "@/Auth/permission/utils";
import { CreateRoleDto } from "@/Auth/role/dto/create-role.dto";
import { UpdateRoleDto } from "@/Auth/role/dto/update-role.dto";
import { ListRolesDto } from "@/Auth/role/dto/list-roles.dto";

const notDeleted = {
  deletedAt: null,
};

const roleSelectWithoutPermissions = {
  id: true,
  tenantId: true,
  name: true,
  createdAt: true,
  updatedAt: true,
};

const roleSelect = {
  ...roleSelectWithoutPermissions,
  permissions: permissionsSelect,
};

export const RoleService = {
  findMany: async (tenantId: tenantId, { page = 1 }: ListRolesDto) => {
    const where = {
      tenantId,
      ...notDeleted,
    };

    const [data, total] = await prisma.$transaction([
      prisma.role.findMany({
        select: roleSelect,
        where,
        ...getOffset(page),
      }),
      prisma.role.count({
        where,
      }),
    ]);

    return {
      data: data.map((role) => ({
        ...role,
        permissions: role.permissions
          ? flattenPermissions(role.permissions)
          : [],
      })),
      total,
    };
  },

  findById: async (tenantId: tenantId, id: Role["id"]) => {
    const data = await prisma.role.findFirstOrThrow({
      select: roleSelect,
      where: {
        tenantId,
        id,
        ...notDeleted,
      },
    });

    return {
      ...data,
      permissions: data.permissions ? flattenPermissions(data.permissions) : [],
    };
  },

  create: async (tenantId: tenantId, roleData: CreateRoleDto) => {
    const authData = getAuthDataOrThrow();

    if (roleData.permissionIds.length === 0) {
      throw new Error("Role must have at least one permission");
    }

    const role = await prisma.$transaction(async (tx) => {
      // Create the role
      const role = await tx.role.create({
        data: {
          tenantId: roleData.tenantId,
          name: roleData.name,
          createdBy: authData.userID,
        },
        select: roleSelectWithoutPermissions,
      });

      // Add permissions if provided
      if (roleData.permissionIds && roleData.permissionIds.length > 0) {
        await tx.rolePermissions.createMany({
          data: roleData.permissionIds.map((permissionId) => ({
            roleId: role.id,
            tenantId: role.tenantId,
            permissionId,
            createdBy: authData.userID,
          })),
        });
      }

      return role;
    });

    if (!role) {
      throw new Error("Failed to create role");
    }

    return RoleService.findById(tenantId, role.id);
  },

  // To simplify the update logic, we do not allow updating the role name.
  // Instead, we only update permissions.
  update: async (
    tenantId: tenantId,
    id: Role["id"],
    roleData: UpdateRoleDto,
  ) => {
    const authData = getAuthDataOrThrow();

    if (roleData.permissionIds.length === 0) {
      throw new Error("Role must have at least one permission");
    }

    await prisma.$transaction(async (tx) => {
      // Remove existing permissions
      await tx.rolePermissions.deleteMany({
        where: {
          roleId: id,
          tenantId,
        },
      });

      // Add new permissions
      await tx.rolePermissions.createMany({
        data: roleData.permissionIds.map((permissionId) => ({
          roleId: id,
          tenantId,
          permissionId,
          createdBy: authData.userID,
        })),
      });
    });

    return await RoleService.findById(tenantId, id);
  },

  delete: async (tenantId: tenantId, id: Role["id"]) => {
    const authData = getAuthDataOrThrow();

    const data = await prisma.role.update({
      where: {
        roleId: {
          tenantId,
          id,
        },
      },
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      },
      select: roleSelectWithoutPermissions,
    });

    return data;
  },
};
