import log from "encore.dev/log";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/backend/utils/check-access";
import { prisma } from "@/db/connection";
import {
  IdentityProviderWhereInput,
  IdentityProviderWhereUniqueInput,
  IdentityProviderOrderByWithRelationInput,
  IdentityProviderUpdateInput,
} from "@/db/client/models";
import type { IdentityProviderService } from "@/identity/backend/types/identity-provider.interfaces";
import { CreateIdentityProviderDto } from "@/identity/backend/dto/create-identity-provider.dto";
import { UpdateIdentityProviderDto } from "@/identity/backend/dto/update-identity-provider.dto";
import { IdentityProviderResponseDto } from "@/identity/backend/dto/identity-provider-response.dto";

const notDeleted = {
  deletedAt: null,
};

export const identityProviderService: IdentityProviderService<IdentityProviderResponseDto> =
  {
    findMany: async ({ page = 1 }) => {
      const where: IdentityProviderWhereInput = {
        ...notDeleted,
      };

      const [data, total] = await Promise.all([
        prisma.identityProvider.findMany({
          where,
          orderBy: {
            name: "asc",
          } as IdentityProviderOrderByWithRelationInput,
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
        where: {
          id,
          ...notDeleted,
        } as IdentityProviderWhereUniqueInput,
      });

      return identityProvider;
    },

    create: async (data: CreateIdentityProviderDto) => {
      const authData = getAuthDataOrThrow();

      const identityProvider = await prisma.identityProvider.create({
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

    update: async (id, data: UpdateIdentityProviderDto) => {
      const authData = getAuthDataOrThrow();

      const where: IdentityProviderWhereUniqueInput = {
        id,
        ...notDeleted,
      };

      // Check if identity provider exists
      const existing = await prisma.identityProvider.findUnique({
        where,
      });

      if (!existing) {
        return null;
      }

      const identityProvider = await prisma.identityProvider.update({
        where,
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.domainHint !== undefined && { domainHint: data.domainHint }),
          ...(data.hostnames !== undefined && { hostnames: data.hostnames }),
          updatedBy: authData.userID,
        } as IdentityProviderUpdateInput,
      });

      log.info("Identity provider updated", {
        identityProviderId: identityProvider.id,
        name: identityProvider.name,
      });

      return identityProvider;
    },

    delete: async (id: string) => {
      const authData = getAuthDataOrThrow();

      const where: IdentityProviderWhereUniqueInput = {
        id,
        ...notDeleted,
      };

      // Check if identity provider exists
      const existing = await prisma.identityProvider.findUnique({
        where,
      });

      if (!existing) {
        return null;
      }

      const identityProvider = await prisma.identityProvider.update({
        where,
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
