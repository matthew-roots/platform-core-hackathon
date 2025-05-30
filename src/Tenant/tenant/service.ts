import { getAuthData } from "~encore/auth";
import { getOffset } from "@/_shared/utils";
import { prisma } from "@/Tenant/database";
import type { Tenant } from "@/Tenant/models";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";
import { TenantByIdDto } from "@/Tenant/tenant/dto/tenant-by-id.dto";
import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { MutateTenantDto } from "@/Tenant/tenant/dto/mutate-tenant.dto";
import { AuthData } from "@/Auth/models";
import { tenantId } from "@/_shared/base-models";

const notDeleted = {
  deletedBy: null,
};

export const TenantService = {
  findMany: async ({ page = 1 }: ListTenantsDto) => {
    const [data, total]: [Tenant[], number] = await prisma.$transaction([
      prisma.tenant.findMany({
        where: notDeleted,
        ...getOffset(page),
      }),
      prisma.tenant.count(),
    ]);

    return {
      data,
      total,
    };
  },

  findById: async (id: tenantId): Promise<Tenant | null> => {
    return await prisma.tenant.findUnique({ where: { id, ...notDeleted } });
  },

  create: async (data: CreateTenantDto): Promise<Tenant> => {
    const authData = getAuthDataOrThrow();

    return await prisma.tenant.create({
      data: { ...data, createdBy: authData.userID },
    });
  },

  update: async (id: tenantId, data: MutateTenantDto): Promise<Tenant> => {
    const authData = getAuthDataOrThrow();

    return await prisma.tenant.update({
      where: { id, ...notDeleted },
      data: { ...data, id, updatedBy: authData.userID },
    });
  },

  delete: async (id: tenantId): Promise<Tenant> => {
    const authData = getAuthDataOrThrow();

    return await prisma.tenant.update({
      where: { id, ...notDeleted },
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      },
    });
  },
};
