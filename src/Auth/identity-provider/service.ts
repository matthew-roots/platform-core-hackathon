import log from "encore.dev/log";
import { getOffset, getAuthDataOrThrow } from "@/_shared/utils";
import { prisma } from "@/Auth/database";
import { identityProviderSelect } from "@/Auth/identity-provider/constants";
import { CreateIdentityProviderDto } from "@/Auth/identity-provider/dto/create-identity-provider.dto";
import { UpdateIdentityProviderDto } from "@/Auth/identity-provider/dto/update-identity-provider.dto";
import { ListIdentityProvidersDto } from "@/Auth/identity-provider/dto/list-identity-providers.dto";

const notDeleted = {
  deletedAt: null,
};

export const IdentityProviderService = {
  findMany: async ({ page = 1 }: ListIdentityProvidersDto) => {
    const where = {
      ...notDeleted,
    };

    const [data, total] = await prisma.$transaction([
      prisma.identityProvider.findMany({
        select: identityProviderSelect,
        where,
        ...getOffset(page),
      }),
      prisma.identityProvider.count({
        where,
      }),
    ]);

    return {
      data,
      total,
    };
  },

  findById: async (id: string) => {
    const identityProvider = await prisma.identityProvider.findUnique({
      select: identityProviderSelect,
      where: {
        id,
        ...notDeleted,
      },
    });

    return identityProvider;
  },

  create: async (data: CreateIdentityProviderDto) => {
    const authData = getAuthDataOrThrow();

    const identityProvider = await prisma.identityProvider.create({
      select: identityProviderSelect,
      data: {
        name: data.name,
        domainHint: data.domainHint,
        hostnames: data.hostnames,
        createdBy: authData.userID,
      },
    });

    log.info("Identity provider created", {
      identityProviderId: identityProvider.id,
      name: identityProvider.name,
    });

    return identityProvider;
  },

  update: async (id: string, data: Omit<UpdateIdentityProviderDto, "id">) => {
    const authData = getAuthDataOrThrow();

    // Check if identity provider exists
    const existing = await prisma.identityProvider.findUnique({
      where: { id, ...notDeleted },
    });

    if (!existing) {
      return null;
    }

    const identityProvider = await prisma.identityProvider.update({
      select: identityProviderSelect,
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.domainHint !== undefined && { domainHint: data.domainHint }),
        ...(data.hostnames !== undefined && { hostnames: data.hostnames }),
        updatedBy: authData.userID,
      },
    });

    log.info("Identity provider updated", {
      identityProviderId: identityProvider.id,
      name: identityProvider.name,
    });

    return identityProvider;
  },

  delete: async (id: string) => {
    const authData = getAuthDataOrThrow();

    // Check if identity provider exists
    const existing = await prisma.identityProvider.findUnique({
      where: { id, ...notDeleted },
    });

    if (!existing) {
      return null;
    }

    const identityProvider = await prisma.identityProvider.update({
      select: identityProviderSelect,
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      },
    });

    log.info("Identity provider deleted", {
      identityProviderId: identityProvider.id,
      name: identityProvider.name,
    });

    return identityProvider;
  },
};
