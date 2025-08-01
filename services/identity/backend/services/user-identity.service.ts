// import log from "encore.dev/log";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/backend/utils/check-access";
import { prisma } from "@/db/connection";
import type {
  UserIdentityCreateInput,
  UserIdentityOrderByWithRelationInput,
  UserIdentityUpdateInput,
  UserIdentityWhereInput,
  UserIdentityWhereUniqueInput,
} from "@/db/client/models";
import type { UserIdentityService } from "@/identity/backend/types/user-identity.interfaces";
import type { UserIdentityResponseDto } from "@/identity/backend/dto/user-identity-response.dto";
import { APIError } from "encore.dev/api";

// to be replaced with prisma-extension-soft-delete
const notDeleted = {
  deletedAt: null,
};

const userIdentityWhereById = (
  id: UserIdentityWhereUniqueInput["id"],
): UserIdentityWhereUniqueInput => ({
  id,
  ...notDeleted,
});

export const userIdentityService: UserIdentityService<UserIdentityResponseDto> =
  {
    findMany: async ({ userId, page = 1 }) => {
      const where: UserIdentityWhereInput = {
        userId,
        ...notDeleted,
      };

      const orderBy: UserIdentityOrderByWithRelationInput = {
        createdAt: "desc",
      };

      const pagination = getOffset(page);

      const [data, total] = await Promise.all([
        prisma.userIdentity.findMany({
          where,
          orderBy,
          ...pagination,
        }),
        prisma.userIdentity.count({
          where,
        }),
      ]);

      return { data, total };
    },

    findById: async (id) => {
      const userIdentity = await prisma.userIdentity.findUnique({
        where: userIdentityWhereById(id),
      });

      return userIdentity;
    },

    findByIdentityProviderUserId: async (identityProviderUserId: string) => {
      const userIdentity = await prisma.userIdentity.findUnique({
        include: {
          identityProvider: true,
          user: true,
        },
        where: {
          identityProviderUserId,
          ...notDeleted,
          user: {
            ...notDeleted,
          },
          identityProvider: {
            ...notDeleted,
          },
        } satisfies UserIdentityWhereInput,
      });

      return userIdentity;
    },

    create: async (data) => {
      const authData = getAuthDataOrThrow();

      const userIdentity = await prisma.userIdentity.create({
        data: {
          user: {
            connect: { id: data.userId },
          },
          identityProvider: {
            connect: { id: data.identityProviderId },
          },
          identityProviderUserId: data.identityProviderUserId,
          createdBy: authData.userID,
        } satisfies UserIdentityCreateInput,
      });

      return userIdentity;
    },

    update: async () => {
      throw APIError.unimplemented("Method not implemented.");
    },

    delete: async (id: string): Promise<UserIdentityResponseDto | null> => {
      const authData = getAuthDataOrThrow();

      const userIdentity = await prisma.userIdentity.update({
        data: {
          deletedAt: new Date(),
          deletedBy: authData.userID,
        } satisfies UserIdentityUpdateInput,
        where: userIdentityWhereById(id),
      });

      return userIdentity;
    },
  };
