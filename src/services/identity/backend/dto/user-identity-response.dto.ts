import type { UserIdentity } from "@/services/identity/backend/models/models";

export interface UserIdentityResponseDto {
  id: UserIdentity["id"];
  userId: UserIdentity["userId"];
  identityProviderId: UserIdentity["identityProviderId"];
  identityProviderUserId: UserIdentity["identityProviderUserId"];
  createdAt: UserIdentity["createdAt"];
  createdBy: UserIdentity["createdBy"];
}
