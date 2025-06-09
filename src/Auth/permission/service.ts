import log from "encore.dev/log";
import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { prisma } from "@/Auth/database";
import {
  PermissionSelect,
  PermissionWhereInput,
} from "@/Auth/db/client/models";
import { PermissionService } from "@/Auth/permission/interfaces";
import type { ListPermissionsDto } from "@/Auth/permission/dto/list-permissions.dto";
import type { CreatePermissionDto } from "@/Auth/permission/dto/create-permission.dto";
import { PermissionResponseDto } from "@/Auth/permission/dto/permission-response.dto";
import { flattenPermissions } from "@/Auth/permission/utils";

const permissionSelect: PermissionSelect = {
  id: true,
  scope: true,
  action: true,
  createdAt: true,
  createdBy: true,
  _count: true,
};

export const permissionService: PermissionService<PermissionResponseDto> = {
  findMany: async ({
    scope,
    page = 1,
    apiKeyId,
    userId,
  }: ListPermissionsDto) => {
    const where: PermissionWhereInput = {
      ...(scope ? { scope } : {}),
    };

    const relationField = apiKeyId
      ? "apiKeyPermissions"
      : userId
      ? "userPermissions"
      : undefined;

    if (relationField) {
      permissionSelect[relationField] = {
        select: {
          tenantId: true,
        },
      };

      where[relationField] = {
        some: {
          ...(apiKeyId ? { apiKeyId } : {}),
          ...(userId ? { userId } : {}),
        },
      };
    }

    const [data, total] = await prisma.$transaction([
      prisma.permission.findMany({
        select: permissionSelect,
        where,
        orderBy: [{ scope: "asc" }, { action: "asc" }],
        ...getOffset(page),
      }),

      prisma.permission.count({
        where,
      }),
    ]);

    return {
      data: flattenPermissions(data, relationField),
      total,
    };
  },

  findById: async (id): Promise<PermissionResponseDto | null> => {
    throw new Error("Method not implemented.");
  },

  create: async (data: CreatePermissionDto): Promise<PermissionResponseDto> => {
    const authData = getAuthDataOrThrow();

    const permission = await prisma.permission.create({
      data: {
        scope: data.scope,
        action: data.action,
        createdBy: authData.userID,
      },
    });

    return {
      ...permission,
      key: `${permission.scope}:${permission.action}`,
    };
  },

  update: async (id, data): Promise<PermissionResponseDto | null> => {
    throw new Error("Method not implemented.");
  },

  delete: async (id): Promise<PermissionResponseDto | null> => {
    const permission = await prisma.permission.delete({
      where: { id },
    });

    return {
      ...permission,
      key: `${permission.scope}:${permission.action}`,
    };
  },

  assignToUser: async (tenantId, userId, permissionIds) => {
    const authData = getAuthDataOrThrow();

    const { count } = await prisma.userTenantPermission.createMany({
      data: permissionIds.map((permissionId) => ({
        tenantId,
        userId,
        permissionId,
        createdBy: authData.userID,
      })),
    });

    return count === permissionIds.length;
  },

  removeFromUser: async (tenantId, userId, permissionIds) => {
    const { count } = await prisma.userTenantPermission.deleteMany({
      where: {
        tenantId,
        userId,
        permissionId: {
          in: permissionIds,
        },
      },
    });

    return count === permissionIds.length;
  },
};
