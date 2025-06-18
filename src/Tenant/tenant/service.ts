import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { prisma } from "@/db/connection";
import { createDecisionTreeCustomer } from "@/Tenant/tenant/utils";
import type { TenantService } from "@/Tenant/tenant/interfaces";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";
import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { UpdateTenantDto } from "@/Tenant/tenant/dto/update-tenant.dto";
import { TenantResponseDto } from "@/Tenant/tenant/dto/tenant-response.dto";
import {
  TenantCreateInput,
  TenantOrderByWithRelationInput,
  TenantUpdateInput,
  TenantWhereInput,
  TenantWhereUniqueInput,
} from "@/db/client/models";

const notDeleted = {
  deletedAt: null,
};

export const tenantService: TenantService<TenantResponseDto> = {
  findMany: async ({ userId, page = 1 }: ListTenantsDto) => {
    const where: TenantWhereInput = {
      ...notDeleted,
      ...(userId ? { users: { some: { userId } } } : {}),
    };

    const [data, total] = await prisma.$transaction([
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

    const decisionTreeCustomer = await createDecisionTreeCustomer(data);

    return prisma.tenant.create({
      data: {
        ...data,
        decisionTreeCustomerId: decisionTreeCustomer.id,
        createdBy: authData.userID,
      } satisfies TenantCreateInput,
    });
  },

  update: async (id, data: UpdateTenantDto) => {
    const authData = getAuthDataOrThrow();

    return await prisma.tenant.update({
      where: { id, ...notDeleted } satisfies TenantWhereUniqueInput,
      data: {
        ...data,
        id,
        updatedBy: authData.userID,
      } satisfies TenantUpdateInput,
    });
  },

  delete: async (id): Promise<TenantResponseDto> => {
    const authData = getAuthDataOrThrow();

    return await prisma.tenant.update({
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      } satisfies TenantUpdateInput,
      where: { id, ...notDeleted } satisfies TenantWhereUniqueInput,
    });
  },
};
