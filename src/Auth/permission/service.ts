import log from "encore.dev/log";
import { getOffset } from "@/_shared/utils";
import { prisma } from "@/Auth/database";
import type { Permission } from "@/Auth/models";
import type { ListPermissionsDto } from "@/Auth/permission/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/Auth/permission/dto/create-permission.dto";

const permissionSelect = {
  id: true,
  scope: true,
  action: true,
  createdAt: true,
  createdBy: true,
};

export const PermissionService = {
  findMany: async ({ scope, page = 1 }: ListPermissionsDto) => {
    const where = scope ? { scope } : {};

    const [data, total] = await prisma.$transaction([
      prisma.permission.findMany({
        select: permissionSelect,
        where,
        ...getOffset(page),
        orderBy: [{ scope: "asc" }, { action: "asc" }],
      }),
      prisma.permission.count({
        where,
      }),
    ]);

    return {
      data: data.map((permission) => ({
        ...permission,
        key: `${permission.scope}:${permission.action}`,
      })),
      total,
    };
  },

  create: async (permissionData: CreatePermissionDto): Promise<Permission> => {
    const key = `${permissionData.scope}:${permissionData.action}`;

    log.info("Creating permission", {
      scope: permissionData.scope,
      action: permissionData.action,
      key,
    });

    const permission = await prisma.permission.create({
      data: {
        scope: permissionData.scope,
        action: permissionData.action,
        createdBy: "system", // TODO: Get from auth context
      },
      select: permissionSelect,
    });

    return {
      ...permission,
      key,
    };
  },

  delete: async (id: string): Promise<Permission | null> => {
    try {
      const permission = await prisma.permission.delete({
        where: { id },
        select: permissionSelect,
      });

      log.info("Deleted permission", {
        id,
        scope: permission.scope,
        action: permission.action,
      });

      return {
        ...permission,
        key: `${permission.scope}:${permission.action}`,
      };
    } catch (error) {
      log.error(error, "Failed to delete permission", { id });
      return null;
    }
  },
};
