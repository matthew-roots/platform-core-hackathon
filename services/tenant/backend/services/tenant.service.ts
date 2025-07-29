import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { getAuthDataOrThrow, getOffset } from "@/libraries/utils/utils";
import { prisma, Prisma } from "@/services/db/connection";
import { createDecisionTreeCustomer } from "@/services/tenant/backend/utils/tenant.utils";
import type { TenantService } from "@/services/tenant/backend/types/tenant.interfaces";
import { ListTenantsDto } from "@/services/tenant/backend/dto/list-tenants.dto";
import { CreateTenantDto } from "@/services/tenant/backend/dto/create-tenant.dto";
import { UpdateTenantDto } from "@/services/tenant/backend/dto/update-tenant.dto";
import { TenantResponseDto } from "@/services/tenant/backend/dto/tenant-response.dto";
import {
  TenantCreateInput,
  TenantOrderByWithRelationInput,
  TenantUpdateInput,
  TenantWhereInput,
  TenantWhereUniqueInput,
} from "@/services/db/client/models";

const notDeleted = {
  deletedAt: null,
};

export const tenantService: TenantService<TenantResponseDto> = {
  findMany: async ({ userId, page = 1 }: ListTenantsDto) => {
    const where: TenantWhereInput = {
      ...notDeleted,
      ...(userId ? { users: { some: { userId } } } : {}),
    };

    const [data, total] = await Promise.all([
      prisma.tenant.findMany({
        where,
        orderBy: { name: "asc" } satisfies TenantOrderByWithRelationInput,
        ...getOffset(page),
      }),
      prisma.tenant.count(),
    ]);

    return {
      data,
      total,
    };
  },

  findById: async (id) => {
    return await prisma.tenant.findUnique({
      where: { id, ...notDeleted } satisfies TenantWhereUniqueInput,
    });
  },

  create: async (data: CreateTenantDto): Promise<TenantResponseDto> => {
    const authData = getAuthDataOrThrow();

    try {
      const tenant = await prisma.$transaction(async (tx) => {
        const existing = await tx.tenant.findFirst({
          where: { name: data.name, ...notDeleted } satisfies TenantWhereInput,
        });

        if (existing) {
          throw APIError.alreadyExists("Tenant with this name already exists");
        }

        const tenant = await tx.tenant.create({
          data: {
            ...data,
            createdBy: authData.userID,
          } satisfies TenantCreateInput,
        });

        await createDecisionTreeCustomer({
          tenantId: tenant.id,
          name: tenant.name,
        });

        return tenant;
      });

      return tenant;
    } catch (error) {
      if (error instanceof APIError) {
        throw error;
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          // Handle unique constraint violation
          throw APIError.alreadyExists("Tenant with this name already exists");
        }
      }

      const e = error as Error;
      log.error("Error creating tenant", {
        cause: e.cause,
        message: e.message,
      });
      throw APIError.internal("Error creating tenant", e);
    }
  },

  update: async (id, data: UpdateTenantDto) => {
    const authData = getAuthDataOrThrow();

    return _updateIfExists(id, {
      ...data,
      updatedBy: authData.userID,
    } satisfies TenantUpdateInput);
  },

  delete: async (id) => {
    const authData = getAuthDataOrThrow();

    return _updateIfExists(id, {
      deletedAt: new Date(),
      deletedBy: authData.userID,
    } satisfies TenantUpdateInput);
  },
};

async function _updateIfExists(
  id: string,
  data: TenantUpdateInput,
): Promise<TenantResponseDto> {
  try {
    return await prisma.tenant.update({
      data,
      where: { id, ...notDeleted } satisfies TenantWhereUniqueInput,
    });
  } catch (error: any) {
    if (error.code === "P2025") {
      throw APIError.notFound("Tenant not found");
    }

    throw APIError.internal("Error updating tenant", error);
  }
}
