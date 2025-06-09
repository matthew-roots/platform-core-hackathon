import { getAuthDataOrThrow } from "@/_shared/utils";
import { prisma } from "@/Auth/database";

export interface CreateUserIdentityDto {
  userId: string;
  emailId: string;
  identityProviderId: string;
  identityProviderUserId: string;
}

export const UserIdentityService = {
  createUserIdentity: async (userData: CreateUserIdentityDto) => {
    const authData = getAuthDataOrThrow();

    return await prisma.userIdentity.create({
      data: {
        userId: userData.userId,
        emailId: userData.emailId,
        identityProviderId: userData.identityProviderId,
        identityProviderUserId: userData.identityProviderUserId,
        createdBy: authData.userID,
      },
    });
  },
};
