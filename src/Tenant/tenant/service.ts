import { secret } from "encore.dev/config";
import { gql, request, GraphQLClient } from "graphql-request";
import { tenantId } from "@/_shared/base-models";
import {
  DEFAULT_JSON_HEADER,
  SUBSCRIPTION_KEY_HEADER_NAME,
} from "@/_shared/constants";
import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { prisma } from "@/db/connection";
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

export const DECISION_TREE_GQL_URL = secret("DECISION_TREE_GQL_URL");
export const DECISION_TREE_SUBSCRIPTION_KEY = secret(
  "DECISION_TREE_SUBSCRIPTION_KEY",
);

type Customer = {
  id: string;
  name: string;
};

type CreateCustomerResponse = {
  createCustomer: Customer;
};

const createDecisionTreeCustomerMutation = gql`
  mutation createCustomer($input: CustomerCreateInput!) {
    createCustomer(input: $input) {
      id
      name
    }
  }
`;

export const tenantService: TenantService<TenantResponseDto> = {
  findMany: async ({ page = 1 }: ListTenantsDto) => {
    const [data, total] = await prisma.$transaction([
      prisma.tenant.findMany({
        where: { ...notDeleted } satisfies TenantWhereInput,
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

    const customer = await request<CreateCustomerResponse>(
      DECISION_TREE_GQL_URL(),
      createDecisionTreeCustomerMutation,
      {
        input: {
          name: data.name,
        },
      },
      {
        ...DEFAULT_JSON_HEADER,
        [SUBSCRIPTION_KEY_HEADER_NAME]: DECISION_TREE_SUBSCRIPTION_KEY(),
      },
    );

    return prisma.tenant.create({
      data: {
        ...data,
        decisionTreeCustomerId: customer.createCustomer.id,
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
