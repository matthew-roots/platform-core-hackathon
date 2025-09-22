// import log from "encore.dev/log";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import { prisma } from "@/db/connection";
import {
  PermissionSelect,
  PermissionWhereInput,
  PermissionOrderByWithRelationInput,
  PermissionWhereUniqueInput,
  UserOrganizationPermissionCreateManyInput,
  UserOrganizationPermissionWhereInput,
} from "@/db/client/models";
import { PermissionService } from "@/permission/permission.interfaces";
import type { ListPermissionsDto } from "./dto/list-permissions.dto";
import type { CreatePermissionDto } from "./dto/create-permission.dto";
import { PermissionResponseDto } from "./dto/permission-response.dto";
import { flattenPermissions } from "@/permission/permission.utils";
import { APIError } from "encore.dev/api";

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

    const orderBy: PermissionOrderByWithRelationInput = {
      createdAt: "desc",
    };

    const relationField = apiKeyId
      ? "apiKeyPermissions"
      : userId
        ? "userPermissions"
        : undefined;

    if (relationField) {
      permissionSelect[relationField] = {
        select: {
          organizationId: true,
        },
      };

      where[relationField] = {
        some: {
          ...(apiKeyId ? { apiKeyId } : {}),
          ...(userId ? { userId } : {}),
        },
      };
    }

    const [data, total] = await Promise.all([
      prisma.permission.findMany({
        select: permissionSelect,
        where,
        orderBy,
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
    throw APIError.unimplemented("Method not implemented.");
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
    throw APIError.unimplemented("Method not implemented.");
  },

  delete: async (id): Promise<PermissionResponseDto | null> => {
    const where: PermissionWhereUniqueInput = {
      id,
    };

    const permission = await prisma.permission.delete({
      where,
    });

    return {
      ...permission,
      key: `${permission.scope}:${permission.action}`,
    };
  },

  assignToUser: async (organizationId, userId, permissionIds) => {
    const authData = getAuthDataOrThrow();

    const { count } = await prisma.userOrganizationPermission.createMany({
      data: permissionIds.map(
        (permissionId): UserOrganizationPermissionCreateManyInput => ({
          organizationId,
          userId,
          permissionId,
          createdBy: authData.userID,
        }),
      ),
    });

    return count === permissionIds.length;
  },

  removeFromUser: async (organizationId, userId, permissionIds) => {
    const where: UserOrganizationPermissionWhereInput = {
      organizationId,
      userId,
      permissionId: {
        in: permissionIds,
      },
    };

    const { count } = await prisma.userOrganizationPermission.deleteMany({
      where,
    });

    return count === permissionIds.length;
  },
};
