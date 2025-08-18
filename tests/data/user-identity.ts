import { userIdentityService } from "@roots-ai/platform-services/user-identity/user-identity.service";
import { generateTestUUIDForIdentifier } from "!tests/utils/uuid-helpers";

export async function createTestUserIdentity(
  userId: string,
  identityProviderId: string,
  overrides?: { identityProviderUserId?: string },
) {
  const data = {
    userId,
    identityProviderId,
    identityProviderUserId:
      overrides?.identityProviderUserId ||
      generateTestUUIDForIdentifier(`${userId}-${identityProviderId}`),
  };

  return userIdentityService.create(data);
}

export async function deleteTestUserIdentity(userIdentityId: string) {
  return userIdentityService.delete(userIdentityId);
}
