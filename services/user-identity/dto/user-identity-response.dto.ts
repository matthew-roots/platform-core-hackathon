import type { UserIdentity } from "@roots-ai/platform-types/user-identity";

export interface UserIdentityResponseDto {
  id: UserIdentity["id"];
  userId: UserIdentity["userId"];
  identityProviderId: UserIdentity["identityProviderId"];
  identityProviderUserId: UserIdentity["identityProviderUserId"];
  createdAt: UserIdentity["createdAt"];
  createdBy: UserIdentity["createdBy"];
}
