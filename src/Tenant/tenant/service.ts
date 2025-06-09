import { secret } from "encore.dev/config";
import { gql, request, GraphQLClient } from "graphql-request";
import { tenantId } from "@/_shared/base-models";
import {
  DEFAULT_JSON_HEADER,
  SUBSCRIPTION_KEY_HEADER_NAME,
} from "@/_shared/constants";
import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { prisma } from "@/Tenant/database";
import type { TenantService } from "@/Tenant/tenant/interfaces";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";
import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { MutateTenantDto } from "@/Tenant/tenant/dto/mutate-tenant.dto";
import { TenantResponseDto } from "@/Tenant/tenant/dto/tenant-response.dto";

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
        where: notDeleted,
        orderBy: { name: "asc" },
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
    return await prisma.tenant.findUnique({ where: { id, ...notDeleted } });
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
      },
    });
  },

  update: async (id, data: MutateTenantDto) => {
    const authData = getAuthDataOrThrow();

    return await prisma.tenant.update({
      where: { id, ...notDeleted },
      data: { ...data, id, updatedBy: authData.userID },
    });
  },

  delete: async (id): Promise<TenantResponseDto> => {
    const authData = getAuthDataOrThrow();

    return await prisma.tenant.update({
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      },
      where: { id, ...notDeleted },
    });
  },
};
