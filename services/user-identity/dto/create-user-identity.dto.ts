import { IsUUID } from "@roots-ai/platform-types/validations";

export interface CreateUserIdentityDto {
  userId: string & IsUUID;
  identityProviderId: string & IsUUID;
  identityProviderUserId: string;
}
